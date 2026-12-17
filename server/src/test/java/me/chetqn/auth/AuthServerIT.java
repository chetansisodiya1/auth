package me.chetqn.auth;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Base64;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import com.nimbusds.jwt.SignedJWT;
import com.github.benmanes.caffeine.cache.Cache;
import jakarta.mail.Multipart;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import me.chetqn.auth.entity.User;
import me.chetqn.auth.repository.UserRepository;
import me.chetqn.auth.security.RateLimits;
import me.chetqn.auth.security.Secrets;
import me.chetqn.auth.service.ExpiryCleanup;
import me.chetqn.auth.service.ClientRegistry;
import me.chetqn.auth.service.EmailService;
import org.junit.jupiter.api.AutoClose;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;

import static java.nio.charset.StandardCharsets.UTF_8;
import static me.chetqn.auth.Browser.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.doReturn;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
@DirtiesContext
@Import(LocalProviders.class)
class AuthServerIT {
    @AutoClose
    private static final TestDatabase DATABASE = new TestDatabase();
    static final String CLIENT_SECRET = UUID.randomUUID().toString();
    static final String PASSWORD = UUID.randomUUID().toString();
    static final String CALLBACK = "http://127.0.0.1:9101/callback";
    static final String VERIFIER = "v".repeat(64);
    @LocalServerPort int port;
    @Autowired LocalProviders providers;
    @Autowired EmailService mailer;
    @Autowired TransactionTemplate transaction;
    @Autowired JdbcClient db;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder passwords;
    @Autowired ExpiryCleanup cleanup;
    @Autowired Secrets secrets;
    @Autowired RateLimits limits;
    @Autowired ClientRegistry clients;
    @MockitoSpyBean Clock clock;
    @Autowired FindByIndexNameSessionRepository<?> sessions;
    Browser browser;

    @DynamicPropertySource
    static void setup(DynamicPropertyRegistry registry) throws Exception {
        DATABASE.configure(registry);
    }

    @BeforeEach
    void init() {
        if (clients.findByClientId("notes") == null) {
            var author = users.saveAndFlush(new User(newEmail(), "Protocol fixture", null, java.time.Instant.now()));
            testClient(author.id(), "notes", "Notes", CALLBACK, CLIENT_SECRET, java.util.Set.of("openid", "profile", "email"));
            testClient(author.id(), "minimal", "Minimal", "http://127.0.0.1:9102/callback", PASSWORD, java.util.Set.of("openid"));
        }
        // Each test has its own request budget. All browsers in the same test share it.
        ((Cache<?, ?>) ReflectionTestUtils.getField(limits, "buckets")).invalidateAll();
        browser = new Browser(port);
        providers.googleEmail = newEmail();
        providers.googleSubject = UUID.randomUUID().toString();
        providers.githubEmail = newEmail();
        providers.githubSubject = ThreadLocalRandom.current().nextLong(1, Long.MAX_VALUE);
        providers.githubVerified = true;
        providers.mailbox.clear();
    }

    // Protocol fixtures exist only in the disposable Testcontainers database.
    private void testClient(String actor, String id, String name, String callback, String password, java.util.Set<String> scopes) {
        String key = UUID.randomUUID().toString();
        clients.save(clients.build(key, id, name, callback, scopes, passwords.encode(password), java.time.Instant.now()));
        db.sql("""
                INSERT INTO managed_applications(registered_id, website, registered_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """).params(key, callback, actor, System.currentTimeMillis(), System.currentTimeMillis()).update();
    }

    @Test
    void enforcesRequestSizeWithAndWithoutAContentLength() {
        browser.session();
        var headers = Map.of("X-CSRF-TOKEN", browser.csrf, "Content-Type", "application/json");
        String oversized = " ".repeat(240_001) + "{}";
        assertThat(browser.send("/api/auth/login", oversized, headers).statusCode()).isEqualTo(413);
        var stream = BodyPublishers.ofInputStream(() -> new ByteArrayInputStream(oversized.getBytes(UTF_8)));
        assertThat(browser.sendBody("/api/auth/login", stream, headers).statusCode()).isEqualTo(413);
    }

    @Test
    void requiresCsrfAndVerifiesAnEmailBeforeCreatingAnAccount() throws Exception {
        String email = newEmail();
        var session = browser.get("/api/session");
        assertThat(session.headers().firstValue("cache-control")).contains("no-store");
        assertThat(session.headers().firstValue("set-cookie").orElseThrow()).contains("HttpOnly", "SameSite=Lax");
        assertThat(browser.read(session, 200).get("user").isNull()).isTrue();
        var body = Map.of("email", email, "password", PASSWORD, "name", "Test Person");
        String guestCookie = browser.cookie;
        String previous = browser.csrf;
        browser.csrf = "incorrect";
        browser.post("auth/register", body, 403);
        browser.csrf = previous;
        var pending = browser.post("auth/register", body, 200);
        assertThat(pending.get("challenge").get("step").asString()).isEqualTo("email");
        assertThat(pending.get("challenge").get("expiresAt").asLong())
                .isGreaterThan(pending.get("challenge").get("resendAt").asLong());
        assertThat(pending.toString()).doesNotContain("demoCode", "passwordHash", PASSWORD);
        assertThat(users.existsByEmail(email)).isFalse();
        browser.post("auth/resend", Map.of(), 429);
        String code = mailValue(email, false);
        browser.post("auth/verify-email", Map.of("code", code.equals("000000") ? "000001" : "000000"), 400);
        var signed = browser.post("auth/verify-email", Map.of("code", code), 200);
        assertThat(signed.get("user").get("email").asString()).isEqualTo(email);
        assertThat(browser.csrf).isNotEqualTo(previous);
        assertThat(browser.cookie).isNotEqualTo(guestCookie);
        assertThat(users.findByEmail(email).orElseThrow().passwordHash()).startsWith("$argon2id$");
        browser.post("account/profile", Map.of("name", "Test", "avatar", "data:image/jpeg;base64,AA=="), 400);
        browser.post("auth/logout", Map.of(), 200);
        browser.post("auth/verify-email", Map.of("code", code), 410);
    }

    @Test
    void verificationMailPreservesLeadingZerosAndOnlySendsAfterCommit() throws Exception {
        String recipient = newEmail();
        transaction.executeWithoutResult(status -> {
            mailer.verify(recipient, "123456");
            status.setRollbackOnly();
        });
        transaction.executeWithoutResult(status -> mailer.verify(recipient, "001234"));
        assertThat(mailValue(recipient, false)).isEqualTo("001234");
        assertThat(providers.mailbox).isEmpty();
    }

    @Test
    void googleRequiresValidStateAndNonceAndDoesNotPersistProviderTokens() {
        var start = params(location(browser.get("/oauth2/authorization/google")));
        assertThat(start.get("code_challenge_method")).isEqualTo("S256");
        assertThat(start.get("nonce")).isNotBlank();
        String failure = location(browser.get("/login/oauth2/code/google?code=test&state=wrong"));
        assertThat(failure).contains("error=provider");
        providers.googleNonce = "wrong-nonce";
        assertThat(location(browser.get("/login/oauth2/code/google?code=test&state=" + encode(start.get("state")))))
                .contains("error=provider");
        assertThat(browser.session().get("user").isNull()).isTrue();
        start = params(location(browser.get("/oauth2/authorization/google")));
        providers.googleNonce = start.get("nonce");
        assertThat(location(browser.get("/login/oauth2/code/google?code=test&state=" + encode(start.get("state")))))
                .endsWith("/dashboard");
        var profile = browser.session().get("user");
        assertThat(profile.get("email").asString()).isEqualTo(providers.googleEmail);
        assertThat(profile.get("passwordChangedAt").isNull()).isTrue();
        browser.post("account/password", Map.of("currentPassword", "", "password", PASSWORD), 200);
        browser.post("auth/logout", Map.of(), 200);
        browser.post("auth/login", Map.of("email", providers.googleEmail, "password", PASSWORD), 200);
    }

    @Test
    void providerEmailCannotTakeOverAnExistingAccount() {
        String email = signIn();
        browser.post("auth/logout", Map.of(), 200);
        providers.googleEmail = email;
        assertThat(socialCallback("google", "")).contains("error=existing");
        assertThat(browser.session().get("user").isNull()).isTrue();
        assertThat(db.sql("SELECT COUNT(*) FROM social_accounts WHERE subject = ?")
                .param(providers.googleSubject).query(Integer.class).single()).isZero();
    }

    @Test
    void providerSuccessRequiresSecondFactorBeforeAccountAccessAndAuthorization() throws Exception {
        assertThat(socialCallback("google", "")).endsWith("/dashboard");
        browser.session();
        var id = users.findByEmail(providers.googleEmail).orElseThrow().id();
        browser.post("auth/logout", Map.of(), 200);
        String recovery = "ABCD2345EFGH";
        db.sql("INSERT INTO two_factor_credentials (user_id, encrypted_secret, last_step) VALUES (?, ?, ?)")
                .params(id, secrets.encrypt("totp:" + id, secrets.bytes(20)), 0).update();
        db.sql("INSERT INTO recovery_codes (user_id, code_digest) VALUES (?, ?)")
                .params(id, secrets.digest("recovery:" + id, recovery)).update();

        String start = authorization();
        browser.flow = params(location(browser.get(start))).get("flow");
        assertThat(socialCallback("google", browser.flow)).endsWith("/two-step-verification?flow=" + browser.flow);
        var pending = browser.session();
        assertThat(pending.get("user").isNull()).isTrue();
        assertThat(pending.get("challenge").get("step").asString()).isEqualTo("two-factor");
        assertThat(pending.get("continueAuthorization").asBoolean()).isFalse();
        browser.post("account/profile", Map.of("name", "No access"), 401);
        browser.post("account/providers/start", Map.of("provider", "github"), 401);
        assertThat(browser.get("/oauth2/continue?flow=" + browser.flow).statusCode()).isEqualTo(401);
        assertThat(params(location(browser.get(start + "&prompt=none"))).get("error")).isEqualTo("login_required");
        var signed = browser.post("auth/two-factor", Map.of("method", "recovery", "code", recovery), 200);
        assertThat(signed.get("continueAuthorization").asBoolean()).isTrue();
        assertThat(signed.get("user").get("recoveryCodesRemaining").asInt()).isZero();
        assertThat(location(browser.get("/oauth2/continue?flow=" + browser.flow))).endsWith(start);
        var callback = params(location(browser.get(start)));
        assertThat(callback.get("state")).isEqualTo(params(start).get("state"));
        assertThat(exchange(callback.get("code"), VERIFIER).statusCode()).isEqualTo(200);
    }

    @Test
    void githubRequiresVerifiedPrimaryEmailAndReturnsToTheOriginalApplication() throws Exception {
        String first = params(location(browser.get(authorization()))).get("flow");
        providers.githubVerified = false;
        String failed = socialCallback("github", first);
        assertThat(failed).contains("error=provider", first);
        assertThat(browser.session().get("user").isNull()).isTrue();
        providers.githubVerified = true;
        String location = socialCallback("github", first);
        assertThat(location).contains("/dashboard?flow=" + first);
        browser.flow = first;
        var snapshot = browser.session();
        assertThat(snapshot.get("user").get("email").asString()).isEqualTo(providers.githubEmail);
        assertThat(snapshot.get("continueAuthorization").asBoolean()).isTrue();
        assertThat(snapshot.toString()).doesNotContain("provider-test-only", "access_token");
    }

    @Test
    void authorizationIsBoundToBrowserAndTabAndIsConsumedOnlyOnce() throws Exception {
        String tabOne = authorization();
        String tabTwo = authorization();
        String first = params(location(browser.get(tabOne))).get("flow");
        String second = params(location(browser.get(tabTwo))).get("flow");
        assertThat(first).isNotEqualTo(second);
        var other = new Browser(port);
        other.flow = first;
        assertThat(other.session().has("application")).isFalse();
        browser.flow = second;
        signIn();
        var parked = browser.session();
        assertThat(parked.get("application").get("name").asString()).isEqualTo("Notes");
        assertThat(parked.get("continueAuthorization").asBoolean()).isTrue();
        assertThat(location(browser.get("/oauth2/continue?flow=" + second))).endsWith(tabTwo);
        assertThat(browser.get("/oauth2/continue?flow=" + second).statusCode()).isEqualTo(410);
        assertThat(location(browser.get("/oauth2/continue?flow=" + first))).endsWith(tabOne);
    }

    @Test
    void rejectsWrongRedirectMissingPkceAndUnregisteredApplicationsBeforeParking() throws Exception {
        String valid = authorization();
        for (String malformed : new String[]{
                valid.replace("9101", "9123"), valid.replace("S256", "plain"),
                valid.replace("client_id=notes", "client_id=unknown"), valid + "&client_id=notes",
                valid.replace("&nonce=oidc-nonce", ""), valid.replace("openid%20", ""),
                valid.replace("code_challenge=", "missing="), valid.replace("state=", "unexpected=")}) {
            var denied = browser.get(malformed);
            assertThat(denied.statusCode()).isEqualTo(400);
            assertThat(denied.headers().firstValue("location")).isEmpty();
        }
        var prompt = params(location(browser.get(valid + "&prompt=none")));
        assertThat(prompt.get("error")).isEqualTo("login_required");
        assertThat(prompt.get("state")).isEqualTo(params(valid).get("state"));
    }

    @Test
    void newAppsOnlyReceiveExplicitlyApprovedScopes() throws Exception {
        var minimal = authorization().replace("client_id=notes", "client_id=minimal").replace("9101", "9102");
        assertThat(browser.get(minimal).statusCode()).isEqualTo(400);
        assertThat(location(browser.get(minimal.replace("openid%20email%20profile", "openid"))))
                .contains("/sign-in?flow=");
        assertThat(browser.get(authorization().replace("profile", "admin")).statusCode()).isEqualTo(400);
    }

    @Test
    void expiresCentralSessionsEvenWhenTheyAreActiveAndRejectsExpiredAppHandles() throws Exception {
        browser.flow = params(location(browser.get(authorization()))).get("flow");
        assertThat(browser.session().has("application")).isTrue();
        db.sql("UPDATE authorization_requests SET expires_at = 0 WHERE id = ?").param(browser.flow).update();
        String email = signIn();
        assertThat(browser.session().has("application")).isFalse();
        assertThat(browser.get("/oauth2/continue?flow=" + browser.flow).statusCode()).isEqualTo(410);
        backdateSignIn(sessions, users.findByEmail(email).orElseThrow().id(), 16 * 60_000L);
        browser.post("account/two-factor/setup", Map.of(), 403);
        backdateSignIn(sessions, users.findByEmail(email).orElseThrow().id(), 8 * 86_400_000L);
        assertThat(browser.session().get("user").isNull()).isTrue();
        assertThat(location(browser.get(authorization()))).contains("/sign-in?flow=");
    }

    private static <S extends Session> void backdateSignIn(FindByIndexNameSessionRepository<S> sessions,
                                                            String id, long elapsed) {
        var sessionsForUser = sessions.findByPrincipalName(id);
        assertThat(sessionsForUser).hasSize(1);
        S session = sessionsForUser.values().iterator().next();
        session.setAttribute("account.signedInAt", System.currentTimeMillis() - elapsed);
        sessions.save(session);
    }

    @Test
    void validatesPkceScopeIssuerAndRevokesAnAlreadyExchangedCode() throws Exception {
        String email = signIn();
        String start = authorization().replace("%20profile", "");
        String callback = location(browser.get(start));
        assertThat(callback).startsWith(CALLBACK + "?");
        assertThat(params(callback).get("state")).isEqualTo(params(start).get("state"));
        String code = params(callback).get("code");
        assertThat(exchange(code, "w".repeat(64)).statusCode()).isEqualTo(400);
        var tokens = browser.read(exchange(code, VERIFIER), 200);
        assertThat(tokens.has("refresh_token")).isFalse();
        String bearer = tokens.get("access_token").asString();
        var idToken = SignedJWT.parse(tokens.get("id_token").asString());
        var claims = idToken.getJWTClaimsSet();
        assertThat(idToken.getHeader().getAlgorithm().getName()).isEqualTo("ES256");
        assertThat(claims.getStringClaim("nonce")).isEqualTo("oidc-nonce");
        assertThat(claims.getIssuer()).isEqualTo("http://localhost:5173");
        assertThat(claims.getAudience()).containsExactly("notes");
        assertThat(claims.getExpirationTime().getTime() - claims.getIssueTime().getTime()).isEqualTo(900_000L);
        assertThat(claims.getStringClaim("email")).isEqualTo(email);
        assertThat(claims.getClaim("name")).isNull();
        var agent = new Browser(port);
        var headers = Map.of("Authorization", "Bearer " + bearer);
        var profile = agent.read(agent.send("/userinfo", null, headers), 200);
        assertThat(profile.has("name")).isFalse();
        assertThat(profile.get("sub").asString()).isEqualTo(claims.getSubject());
        assertThat(location(agent.send(authorization(), null, headers))).contains("/sign-in?flow=");
        assertThat(exchange(code, VERIFIER).statusCode()).isEqualTo(400);
        assertThat(agent.send("/userinfo", null, headers).statusCode()).isEqualTo(401);
    }

    @Test
    void concurrentTokenRequestsCannotBothRedeemACode() throws Exception {
        signIn();
        String code = params(location(browser.get(authorization()))).get("code");
        var one = CompletableFuture.supplyAsync(() -> exchange(code, VERIFIER).statusCode());
        var two = CompletableFuture.supplyAsync(() -> exchange(code, VERIFIER).statusCode());
        assertThat(java.util.List.of(one.join(), two.join())).containsExactlyInAnyOrder(200, 400);
    }

    @Test
    void expiresAuthorizationCodesAndCleansAbandonedRecords() throws Exception {
        signIn();
        String code = params(location(browser.get(authorization()))).get("code");
        db.sql("""
                UPDATE oauth2_authorization SET authorization_code_issued_at = CURRENT_TIMESTAMP - INTERVAL 6 MINUTE,
                authorization_code_expires_at = CURRENT_TIMESTAMP - INTERVAL 4 MINUTE
                WHERE authorization_code_value = ?
                """).param(code.getBytes(UTF_8)).update();
        assertThat(exchange(code, VERIFIER).statusCode()).isEqualTo(400);
        cleanup.removeExpiredRecords();
        assertThat(db.sql("SELECT COUNT(*) FROM oauth2_authorization WHERE authorization_code_value = ?")
                .param(code.getBytes(UTF_8)).query(Integer.class).single()).isZero();
    }

    @Test
    void incorrectEmailCodesAreCountedAndExpiredOnTheServer() {
        browser.session();
        String email = newEmail();
        browser.post("auth/register", Map.of("email", email, "password", PASSWORD, "name", "Signup"), 200);
        db.sql("UPDATE email_verifications SET code_digest = ? WHERE email = ?")
                .params(new byte[32], email).update();
        for (int i = 0; i < 6; i++) browser.post("auth/verify-email", Map.of("code", "000000"), 400);
        browser.post("auth/verify-email", Map.of("code", "000000"), 410);
        assertThat(browser.session().get("challenge").isNull()).isTrue();
        assertThat(users.existsByEmail(email)).isFalse();
    }

    @Test
    void passwordResetIsSingleUseAndInvalidatesExistingSessions() throws Exception {
        String email = signIn();
        var visitor = new Browser(port);
        visitor.session();
        assertThat(visitor.post("auth/forgot-password", Map.of("email", newEmail()), 200).isEmpty()).isTrue();
        assertThat(visitor.post("auth/forgot-password", Map.of("email", email), 200).isEmpty()).isTrue();
        var token = mailValue(email, true);
        var form = Map.of("token", token, "password", "different-" + PASSWORD);
        visitor.post("auth/reset-password", form, 200);
        visitor.post("auth/reset-password", form, 400);
        assertThat(browser.session().get("user").isNull()).isTrue();
        browser.post("auth/login", Map.of("email", email, "password", PASSWORD), 400);
    }

    @Test
    void passwordChangeRevokesOtherSessionsButRetainsThisBrowser() {
        String email = signIn();
        var other = new Browser(port);
        other.session();
        other.post("auth/login", Map.of("email", email, "password", PASSWORD), 200);
        browser.post("account/password", Map.of("currentPassword", "bad", "password", "new-" + PASSWORD), 400);
        browser.post("account/password", Map.of("currentPassword", PASSWORD, "password", "new-" + PASSWORD), 200);
        assertThat(other.session().get("user").isNull()).isTrue();
        assertThat(browser.session().get("user").get("email").asString()).isEqualTo(email);
    }

    @Test
    void rateLimitsByAccountAcrossBrowserSessions() {
        String email = newEmail();
        var form = Map.of("email", email, "password", PASSWORD);
        for (int i = 0; i < 11; i++) {
            var attempt = new Browser(port);
            attempt.session();
            attempt.post("auth/login", form, i == 10 ? 429 : 400);
        }
    }

    @Test
    void linkGithubToGoogleRequiresExplicitConfirmationAndPreservesOneAccount() throws Exception {
        providers.githubEmail = providers.googleEmail.toUpperCase(java.util.Locale.ROOT);
        assertThat(socialCallback("google", "")).endsWith("/dashboard");
        String userId = users.findByEmail(providers.googleEmail).orElseThrow().id();
        long total = users.count();
        browser.session();
        browser.post("auth/logout", Map.of(), 200);
        assertThat(socialCallback("github", "")).contains("error=existing");
        assertThat(browser.session().get("user").isNull()).isTrue();
        assertThat(socialCallback("google", "")).endsWith("/dashboard");
        var before = browser.session().get("user");
        assertThat(before.get("providers").get(0).get("linked").asBoolean()).isTrue();
        assertThat(before.get("providers").get(1).get("linked").asBoolean()).isFalse();
        var other = new Browser(port);
        var start = params(location(other.get("/oauth2/authorization/google")));
        providers.googleNonce = start.get("nonce");
        assertThat(location(other.get("/login/oauth2/code/google?code=test&state=" + encode(start.get("state")))))
                .endsWith("/dashboard");
        other.session();

        String callback = startLink("github");
        assertThat(location(browser.get(callback))).endsWith("/security?link=review");
        var review = browser.session().get("user");
        var pending = review.get("pendingLink");
        assertThat(pending.get("provider").asString()).isEqualTo("github");
        assertThat(review.get("lastSignIn")).isEqualTo(before.get("lastSignIn"));
        assertThat(pending.toString()).doesNotContain(String.valueOf(providers.githubSubject), "provider-test-only");
        assertThat(identityCount(userId)).isEqualTo(1);
        var approval = Map.of("token", pending.get("token").asString(), "confirm", true);
        other.post("account/providers/finish", approval, 410);
        browser.post("account/providers/finish", Map.of("token", "w".repeat(43), "confirm", true), 410);
        String cookie = browser.cookie;
        String csrf = browser.csrf;
        var linked = browser.post("account/providers/finish", approval, 200).get("user");
        assertThat(browser.cookie).isNotEqualTo(cookie);
        assertThat(browser.csrf).isNotEqualTo(csrf);
        assertThat(linked.get("providers").get(1).get("linked").asBoolean()).isTrue();
        assertThat(linked.has("pendingLink")).isFalse();
        assertThat(other.session().get("user").isNull()).isTrue();
        browser.post("account/providers/finish", approval, 410);
        browser.post("account/providers/start", Map.of("provider", "github"), 409);
        assertThat(location(browser.get(callback))).endsWith("/security?link=failed");
        assertThat(identityCount(userId)).isEqualTo(2);
        browser.session();
        browser.post("auth/logout", Map.of(), 200);
        assertThat(socialCallback("github", "")).endsWith("/dashboard");
        var returning = browser.session().get("user");
        assertThat(returning.get("email")).isEqualTo(before.get("email"));
        assertThat(returning.get("name")).isEqualTo(before.get("name"));
        String code = params(location(browser.get(authorization()))).get("code");
        var grant = browser.read(exchange(code, VERIFIER), 200);
        assertThat(SignedJWT.parse(grant.get("id_token").asString()).getJWTClaimsSet().getSubject()).isEqualTo(userId);
        assertThat(users.count()).isEqualTo(total);
    }

    @Test
    void linkingRequiresRecentAuthenticatedSessionCsrfAndTheOriginalProviderState() {
        browser.session();
        var github = Map.of("provider", "github");
        browser.post("account/providers/start", github, 401);
        String email = signIn();
        var id = users.findByEmail(email).orElseThrow().id();
        providers.githubEmail = email;
        browser.post("account/providers/start", Map.of("provider", "unknown"), 400);
        String csrf = browser.csrf;
        browser.csrf = "invalid";
        browser.post("account/providers/start", github, 403);
        browser.csrf = csrf;
        assertThat(location(browser.get("/oauth2/authorization/github?link=true"))).endsWith("/dashboard");
        String callback = startLink("github");
        assertThat(location(new Browser(port).get(callback))).contains("error=provider");
        assertThat(location(browser.get(callback.replace("/github?", "/google?")))).endsWith("/security?link=failed");
        assertThat(location(browser.get(callback + "&state=wrong"))).endsWith("/security?link=failed");
        assertThat(browser.session().get("user").has("pendingLink")).isFalse();
        assertThat(location(browser.get(callback))).endsWith("/security?link=review");
        var pending = browser.session().get("user").get("pendingLink");
        var approval = Map.of("token", pending.get("token").asString(), "confirm", true);
        browser.csrf = "invalid";
        browser.post("account/providers/finish", approval, 403);
        browser.session();
        browser.post("account/providers/finish", Map.of("token", pending.get("token").asString(), "confirm", false), 200);
        browser.post("account/providers/finish", approval, 410);
        String lateCallback = startLink("github");
        backdateSignIn(sessions, id, 16 * 60_000L);
        browser.post("account/providers/start", github, 403);
        assertThat(location(browser.get(lateCallback))).endsWith("/security?link=expired");
        assertThat(browser.session().get("user").has("pendingLink")).isFalse();
        assertThat(identityCount(id)).isZero();
    }

    @Test
    void linkReviewExpiresAtTenMinutesOrWhenRecentAuthenticationEnds() {
        String email = signIn();
        String userId = users.findByEmail(email).orElseThrow().id();
        providers.githubEmail = email;
        String first = githubApproval(browser);
        long now = clock.millis();
        doReturn(now + 11 * 60_000L).when(clock).millis();
        browser.post("account/providers/finish", Map.of("token", first, "confirm", true), 410);
        assertThat(browser.session().get("user").has("pendingLink")).isFalse();
        String second = githubApproval(browser);
        doReturn(now + 16 * 60_000L).when(clock).millis();
        browser.post("account/providers/finish", Map.of("token", second, "confirm", true), 410);
        browser.post("account/providers/start", Map.of("provider", "github"), 403);
        assertThat(identityCount(userId)).isZero();
    }

    @Test
    void deniedConsentConsumesStateAndRepeatedStartsAreLimited() {
        String email = signIn();
        providers.githubEmail = email;
        String callback = startLink("github");
        assertThat(location(browser.get(callback.replace("code=sample", "error=access_denied"))))
                .endsWith("/security?link=failed");
        assertThat(location(browser.get(callback))).endsWith("/security?link=failed");
        assertThat(browser.session().get("user").has("pendingLink")).isFalse();
        for (int i = 0; i < 7; i++) startLink("github");
        browser.post("account/providers/start", Map.of("provider", "github"), 429);
        assertThat(identityCount(users.findByEmail(email).orElseThrow().id())).isZero();
    }

    @Test
    void anOlderTabOrGuestLoginCannotReplaceTheChosenLink() {
        var guest = params(location(browser.get("/oauth2/authorization/github")));
        String email = signIn();
        String userId = users.findByEmail(email).orElseThrow().id();
        long total = users.count();
        providers.githubEmail = email;
        String current = startLink("github");
        String replacement = startLink("github");
        assertThat(location(browser.get("/login/oauth2/code/github?code=sample&state=" + encode(guest.get("state")))))
                .endsWith("/security?link=failed");
        assertThat(location(browser.get(current))).endsWith("/security?link=failed");
        assertThat(browser.session().get("user").has("pendingLink")).isFalse();
        assertThat(location(browser.get(replacement))).endsWith("/security?link=review");
        var stale = browser.session().get("user").get("pendingLink").get("token").asString();
        assertThat(location(browser.get(startLink("github")))).endsWith("/security?link=review");
        var latest = browser.session().get("user").get("pendingLink").get("token").asString();
        assertThat(latest).isNotEqualTo(stale);
        browser.post("account/providers/finish", Map.of("token", stale, "confirm", true), 410);
        browser.post("account/providers/finish", Map.of("token", latest, "confirm", false), 200);
        assertThat(identityCount(userId)).isZero();
        assertThat(users.count()).isEqualTo(total);
    }

    @Test
    void concurrentApprovalsCanAddOnlyOneIdentityAndKeepOneSession() {
        String email = signIn();
        var user = users.findByEmail(email).orElseThrow();
        long total = users.count();
        providers.githubEmail = email;
        Browser other = new Browser(port);
        other.session();
        other.post("auth/login", Map.of("email", email, "password", PASSWORD), 200);
        String first = githubApproval(browser);
        String second = githubApproval(other);
        var one = CompletableFuture.supplyAsync(() -> confirm(browser, first));
        var two = CompletableFuture.supplyAsync(() -> confirm(other, second));
        var results = java.util.List.of(one.join(), two.join());
        assertThat(results).containsOnlyOnce(200).allMatch(code -> code == 200 || code == 401 || code == 403);
        assertThat(browser.session().get("user").isNull()).isNotEqualTo(other.session().get("user").isNull());
        assertThat(users.findById(user.id()).orElseThrow().securityVersion()).isEqualTo(user.securityVersion() + 1);
        assertThat(identityCount(user.id())).isEqualTo(1);
        assertThat(users.count()).isEqualTo(total);
    }

    private String githubApproval(Browser client) {
        assertThat(location(client.get(startLink(client, "github")))).endsWith("/security?link=review");
        return client.session().get("user").get("pendingLink").get("token").asString();
    }

    private int confirm(Browser client, String token) {
        return client.send("/api/account/providers/finish", "{\"token\":\"" + token + "\",\"confirm\":true}",
                Map.of("X-CSRF-TOKEN", client.csrf, "Content-Type", "application/json")).statusCode();
    }

    @Test
    void invalidOrMismatchedIdentitiesNeverCreateAccountsOrReplaceAnExistingLink() {
        String currentEmail = signIn();
        var current = users.findByEmail(currentEmail).orElseThrow();
        var other = users.saveAndFlush(new User(newEmail(), "Other", null, java.time.Instant.now()));
        long total = users.count();
        assertThat(location(browser.get(startLink("github")))).endsWith("/security?link=mismatch");
        assertThat(browser.session().get("user").get("email").asString()).isEqualTo(currentEmail);
        providers.githubEmail = currentEmail;
        providers.githubVerified = false;
        assertThat(location(browser.get(startLink("github")))).endsWith("/security?link=failed");
        assertThat(browser.session().get("user").has("pendingLink")).isFalse();
        providers.githubVerified = true;
        assertThat(location(browser.get(startLink("github")))).endsWith("/security?link=review");
        var token = browser.session().get("user").get("pendingLink").get("token").asString();
        // Another account acquired this subject between the provider callback and the approval.
        db.sql("INSERT INTO social_accounts (provider,subject,user_id) VALUES ('github',?,?)")
                .params(Long.toString(providers.githubSubject), other.id()).update();
        browser.post("account/providers/finish", Map.of("token", token, "confirm", true), 409);
        assertThat(location(browser.get(startLink("github")))).endsWith("/security?link=conflict");
        assertThat(browser.session().get("user").has("pendingLink")).isFalse();
        assertThat(identityCount(current.id())).isZero();
        assertThat(identityCount(other.id())).isEqualTo(1);
        assertThat(users.count()).isEqualTo(total);
    }

    @Test
    void linkingGoogleToPasswordAccountKeepsItsPasswordAndEnforcesMfaOnLaterLogins() {
        String email = signIn();
        providers.googleEmail = email;
        var original = users.findByEmail(email).orElseThrow();
        String callback = startLink("google");
        providers.googleNonce = "invalid";
        assertThat(location(browser.get(callback))).endsWith("/security?link=failed");
        assertThat(browser.session().get("user").has("pendingLink")).isFalse();
        assertThat(location(browser.get(startLink("google")))).endsWith("/security?link=review");
        var token = browser.session().get("user").get("pendingLink").get("token").asString();
        browser.post("account/providers/finish", Map.of("token", token, "confirm", true), 200);
        assertThat(users.findByEmail(email).orElseThrow().passwordHash()).isEqualTo(original.passwordHash());
        assertThat(identityCount(original.id())).isEqualTo(1);
        browser.post("auth/logout", Map.of(), 200);
        db.sql("INSERT INTO two_factor_credentials (user_id, encrypted_secret, last_step) VALUES (?, ?, ?)")
                .params(original.id(), secrets.encrypt("totp:" + original.id(), secrets.bytes(20)), 0).update();
        assertThat(socialCallback("google", "")).endsWith("/two-step-verification");
        var login = browser.session();
        assertThat(login.get("user").isNull()).isTrue();
        assertThat(login.get("challenge").get("step").asString()).isEqualTo("two-factor");
    }

    @Test
    void logoutOrSecurityChangeCancelsPendingLinksWithoutCreatingUsers() {
        String email = signIn();
        providers.githubEmail = email;
        var id = users.findByEmail(email).orElseThrow().id();
        long total = users.count();
        var first = startLink("github");
        browser.post("auth/logout", Map.of(), 200);
        assertThat(location(browser.get(first))).contains("error=provider");
        browser.session();
        browser.post("auth/login", Map.of("email", email, "password", PASSWORD), 200);
        assertThat(location(browser.get(startLink("github")))).endsWith("/security?link=review");
        String token = browser.session().get("user").get("pendingLink").get("token").asString();
        browser.post("account/password", Map.of("currentPassword", PASSWORD, "password", "new-" + PASSWORD), 200);
        browser.post("account/providers/finish", Map.of("token", token, "confirm", true), 410);
        assertThat(identityCount(id)).isZero();
        assertThat(users.count()).isEqualTo(total);
    }

    private int identityCount(String userId) {
        return db.sql("SELECT COUNT(*) FROM social_accounts WHERE user_id = ?")
                .param(userId).query(Integer.class).single();
    }

    private String startLink(String provider) {
        return startLink(browser, provider);
    }

    private String startLink(Browser client, String provider) {
        var response = client.post("account/providers/start", Map.of("provider", provider), 200);
        var request = params(response.get("authorizationUrl").asString());
        assertThat(request.get("code_challenge_method")).isEqualTo("S256");
        assertThat(request.get("prompt")).isEqualTo("select_account");
        if (provider.equals("google")) providers.googleNonce = request.get("nonce");
        return "/login/oauth2/code/" + provider + "?code=sample&state=" + encode(request.get("state"));
    }

    private String signIn() {
        String email = newEmail();
        users.saveAndFlush(new User(email, "Test Person", passwords.encode(PASSWORD), java.time.Instant.now()));
        browser.session();
        browser.post("auth/login", Map.of("email", email, "password", PASSWORD), 200);
        return email;
    }

    private HttpResponse<String> exchange(String code, String verifier) {
        return new Browser(port).send("/oauth2/token",
                "grant_type=authorization_code&code=" + encode(code) + "&code_verifier=" + verifier
                        + "&redirect_uri=" + encode(CALLBACK),
                Map.of("Content-Type", "application/x-www-form-urlencoded", "Authorization", basic("notes", CLIENT_SECRET)));
    }

    private String socialCallback(String provider, String flow) {
        String location = location(browser.get("/oauth2/authorization/" + provider + "?flow=" + flow));
        if (provider.equals("google")) providers.googleNonce = params(location).get("nonce");
        String state = params(location).get("state");
        return location(browser.get("/login/oauth2/code/" + provider + "?code=sample&state=" + encode(state)));
    }

    private String mailValue(String recipient, boolean reset) throws Exception {
        var queued = providers.mailbox.poll(4, TimeUnit.SECONDS);
        assertThat(queued).isNotNull();
        // Decode the actual MIME bytes a receiving client gets, including transfer encodings.
        var wire = new ByteArrayOutputStream();
        queued.writeTo(wire);
        var mail = new MimeMessage(jakarta.mail.Session.getInstance(new Properties()),
                new ByteArrayInputStream(wire.toByteArray()));
        assertThat(((InternetAddress) mail.getFrom()[0]).getPersonal()).isEqualTo("Chetqn Auth");
        assertThat(mail.getAllRecipients()).containsExactly(new InternetAddress(recipient));
        assertThat(mail.getSubject()).isEqualTo(reset ? "Reset your Chetqn Auth password" : "Your Chetqn Auth verification code");
        assertThat(mail.isMimeType("multipart/related")).isTrue();
        var parts = (Multipart) mail.getContent();
        assertThat(parts.getCount()).isEqualTo(2);
        var logo = parts.getBodyPart(1);
        assertThat(logo.getDisposition()).isEqualTo("inline");
        assertThat(logo.getHeader("Content-ID")).containsExactly("<ca-mark>");
        assertThat(logo.isMimeType("image/png")).isTrue();
        assertThat(logo.getInputStream().readAllBytes()).startsWith((byte) 0x89, (byte) 'P', (byte) 'N', (byte) 'G');
        assertThat(parts.getBodyPart(0).isMimeType("multipart/alternative")).isTrue();
        var bodies = (Multipart) parts.getBodyPart(0).getContent();
        assertThat(bodies.getBodyPart(0).isMimeType("text/plain")).isTrue();
        assertThat(bodies.getBodyPart(1).isMimeType("text/html")).isTrue();
        String plain = (String) bodies.getBodyPart(0).getContent();
        String html = (String) bodies.getBodyPart(1).getContent();
        String lifetime = reset ? "15 minutes" : "10 minutes";
        assertThat(plain).contains(lifetime).doesNotContain("{{");
        var match = Pattern.compile(reset ? "token=([A-Za-z0-9_-]{43})" : "\\b([0-9]{6})\\b").matcher(plain);
        assertThat(match.find()).isTrue();
        String value = reset ? "http://localhost:5173/reset-password?token=" + match.group(1) : match.group(1);
        assertThat(plain).contains(value);
        assertThat(html).contains(lifetime, "src=\"cid:ca-mark\"", reset ? "href=\"" + value + "\"" : ">" + value + "<")
                .doesNotContain("{{", "src=\"http");
        return match.group(1);
    }

    private static String newEmail() {
        return UUID.randomUUID() + "@example.com";
    }

    private String authorization() throws Exception {
        String challenge = Base64.getUrlEncoder().withoutPadding().encodeToString(
                MessageDigest.getInstance("SHA-256").digest(VERIFIER.getBytes(UTF_8)));
        return "/oauth2/authorize?client_id=notes&redirect_uri=" + encode(CALLBACK)
                + "&response_type=code&scope=openid%20email%20profile&state=" + UUID.randomUUID()
                + "&nonce=oidc-nonce&code_challenge_method=S256&code_challenge=" + challenge;
    }
}
