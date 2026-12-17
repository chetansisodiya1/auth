package me.chetqn.auth;

import java.net.http.HttpResponse;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.github.benmanes.caffeine.cache.Cache;
import com.nimbusds.jwt.SignedJWT;
import me.chetqn.auth.entity.User;
import me.chetqn.auth.repository.UserRepository;
import me.chetqn.auth.security.RateLimits;
import me.chetqn.auth.security.Secrets;
import me.chetqn.auth.security.TestCodes;
import org.apache.commons.codec.binary.Base32;
import org.junit.jupiter.api.AutoClose;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.JsonNode;

import static java.nio.charset.StandardCharsets.UTF_8;
import static me.chetqn.auth.Browser.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.doReturn;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
@DirtiesContext
class AdminServerIT {
    @AutoClose
    private static final TestDatabase DATABASE = new TestDatabase();
    private static final String PASSWORD = UUID.randomUUID().toString();
    private static final String CALLBACK = "https://test.example.com/callback";
    private static final String VERIFIER = "c".repeat(64);
    @LocalServerPort int port;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder passwords;
    @Autowired RateLimits limits;
    @Autowired Secrets secrets;
    @Autowired JdbcClient db;
    @MockitoSpyBean Clock clock;
    long now;

    @DynamicPropertySource
    static void setup(DynamicPropertyRegistry registry) throws Exception {
        DATABASE.configure(registry);
    }

    @BeforeEach
    void resetFixtures() {
        // Only this test class uses the disposable database.
        db.sql("UPDATE users SET account_role='USER' WHERE account_role <> 'USER'").update();
        db.sql("DELETE FROM admin_setup").update();
        ((Cache<?, ?>) ReflectionTestUtils.getField(limits, "buckets")).invalidateAll();
        now = System.currentTimeMillis();
    }

    private record Account(Browser browser, String id, String email, byte[] key) {}

    private void advance(long seconds) {
        now += seconds * 1000;
        doReturn(now).when(clock).millis();
        doReturn(Instant.ofEpochMilli(now)).when(clock).instant();
    }

    private String proof(Account account) {
        advance(30);
        return TestCodes.at(account.key(), now / 1000);
    }

    private Account account(boolean twoFactor) {
        String email = UUID.randomUUID() + "@example.test";
        User user = users.saveAndFlush(new User(email, "Test Member", passwords.encode(PASSWORD), Instant.now()));
        Browser browser = new Browser(port);
        browser.session();
        var snapshot = browser.post("auth/login", Map.of("email", email, "password", PASSWORD), 200);
        assertThat(snapshot.get("user").get("role").asString()).isEqualTo("USER");
        assertThat(snapshot.get("user").get("id").asString()).isEqualTo(user.id());
        var account = new Account(browser, user.id(), email, null);
        return twoFactor ? enroll(account) : account;
    }

    private Account enroll(Account user) {
        String secret = user.browser().post("account/two-factor/setup", Map.of(), 200).get("secret").asString();
        var account = new Account(user.browser(), user.id(), user.email(), Base32.builder().get().decode(secret));
        user.browser().post("account/two-factor/enable", Map.of("code", proof(account)), 200);
        return account;
    }

    private String nominate(Account account) {
        String key = HexFormat.of().formatHex(secrets.bytes(32));
        db.sql("INSERT INTO admin_setup VALUES (1, ?, UNHEX(SHA2(?, 256)), ?)")
                .params(account.id(), key, now + 600000).update();
        return key;
    }

    private Account firstAdmin() {
        var user = account(true);
        var result = user.browser().post("account/admin/claim",
                Map.of("key", nominate(user), "code", proof(user)), 200);
        assertThat(result.get("user").get("role").asString()).isEqualTo("ADMIN");
        return user;
    }

    private JsonNode read(Account actor, String path) {
        var response = actor.browser().get("/api/admin/" + path);
        assertThat(response.headers().firstValue("cache-control")).contains("no-store");
        return actor.browser().read(response, 200);
    }

    private void change(Account actor, Account target, String change, int status) {
        actor.browser().post("admin/users/" + target.id(), Map.of("action", change, "code", proof(actor)), status);
    }

    @Test
    void claimIsBoundToNominatedUserAndFreshProofWithNoAutomaticAdmin() {
        Browser guest = new Browser(port);
        assertThat(guest.get("/api/admin/users").statusCode()).isEqualTo(401);
        var person = account(true);
        var other = account(true);
        var browser = person.browser();
        assertThat(browser.get("/api/admin/overview").statusCode()).isEqualTo(403);
        browser.post("account/admin/unlock", Map.of("code", proof(person)), 403);
        String key = nominate(person);
        assertThat(browser.session().get("user").get("adminSetup").asBoolean()).isTrue();
        assertThat(other.browser().session().get("user").get("adminSetup").asBoolean()).isFalse();
        other.browser().post("account/admin/claim", Map.of("key", key, "code", proof(other)), 403);
        browser.post("account/admin/claim", Map.of("key", "0".repeat(64), "code", proof(person)), 403);
        String otp = proof(person);
        var form = Map.of("key", key, "code", otp);
        browser.csrf = "invalid";
        browser.post("account/admin/claim", form, 403);
        browser.session();
        String cookie = browser.cookie;
        String csrf = browser.csrf;
        var claimed = browser.post("account/admin/claim", form, 200);
        assertThat(browser.cookie).isNotEqualTo(cookie);
        assertThat(browser.csrf).isNotEqualTo(csrf);
        assertThat(claimed.get("user").get("adminSetup").asBoolean()).isFalse();
        assertThat(claimed.get("user").get("adminUntil").asLong()).isGreaterThan(now);
        browser.post("account/admin/claim", form, 403);
        var secondKey = nominate(other);
        assertThat(other.browser().session().get("user").get("adminSetup").asBoolean()).isFalse();
        other.browser().post("account/admin/claim", Map.of("key", secondKey, "code", proof(other)), 403);
        assertThat(db.sql("SELECT COUNT(*) FROM users WHERE account_role='ADMIN'").query(Integer.class).single()).isOne();
        browser.post("account/two-factor/disable", Map.of("method", "authenticator", "code", proof(person)), 403);
        assertThat(read(person, "overview").get("growth").size()).isEqualTo(14);
        browser.post("account/admin/lock", Map.of(), 200);
        assertThat(browser.get("/api/admin/sessions").statusCode()).isEqualTo(403);
        browser.post("account/admin/unlock", Map.of("code", proof(person)), 200);
        advance(901);
        assertThat(browser.get("/api/admin/overview").statusCode()).isEqualTo(403);
        assertThat(browser.session().get("user").get("adminUntil").isNull()).isTrue();
    }

    @Test
    void expiredClaimsAndAccountsWithoutAnAuthenticatorAreRejected() {
        var user = account(false);
        String key = nominate(user);
        user.browser().post("account/admin/claim", Map.of("key", key, "code", "123456"), 403);
        db.sql("DELETE FROM admin_setup").update();
        var enrolled = account(true);
        String expired = nominate(enrolled);
        advance(610);
        enrolled.browser().post("account/admin/claim", Map.of("key", expired, "code", proof(enrolled)), 403);
        assertThat(users.findById(enrolled.id()).orElseThrow().role()).isEqualTo(User.Role.USER);
    }

    @Test
    void searchesAndModeratesAccountsWithoutExposingCredentials() {
        var admin = firstAdmin();
        var person = account(false);
        var browser = admin.browser();
        var list = read(admin, "users?q=" + encode(person.email()) + "&status=active");
        assertThat(list.get("total").asInt()).isOne();
        var item = read(admin, "users/" + person.id());
        assertThat(item.get("sessions").asInt()).isOne();
        assertThat(item.get("lastLoginAt").isNumber()).isTrue();
        assertThat(item.toString()).doesNotContain("passwordHash", PASSWORD, "$argon", "secret");
        assertThat(browser.get("/api/admin/users?page=0").statusCode()).isEqualTo(400);
        var sessions = read(admin, "sessions?userId=" + person.id());
        assertThat(sessions.get("total").asInt()).isOne();
        assertThat(sessions.toString()).doesNotContain(person.browser().cookie.split("=")[1]);
        String ref = sessions.get("items").get(0).get("id").asString();
        browser.post("admin/sessions/" + ref + "/revoke", Map.of("code", proof(admin)), 200);
        assertThat(person.browser().session().get("user").isNull()).isTrue();
        var creds = Map.of("email", person.email(), "password", PASSWORD);
        person.browser().post("auth/login", creds, 200);
        change(admin, person, "SIGN_OUT", 200);
        assertThat(person.browser().session().get("user").isNull()).isTrue();
        person.browser().post("auth/login", creds, 200);
        change(admin, person, "BLOCK", 200);
        assertThat(person.browser().session().get("user").isNull()).isTrue();
        person.browser().post("auth/login", creds, 400);
        change(admin, person, "UNBLOCK", 200);
        person.browser().post("auth/login", creds, 200);
        change(admin, admin, "BLOCK", 403);
        change(admin, person, "PROMOTE", 409);
        var events = read(admin, "activity?type=USER_BLOCKED");
        assertThat(events.get("items").get(0).get("target").asString()).isEqualTo(person.email());
        assertThat(read(admin, "activity").toString()).doesNotContain(PASSWORD, "secret", "cookie", "proof_digest");
        assertThat(read(admin, "activity?type=SIGN_IN_FAILED").get("total").asInt()).isPositive();
    }

    @Test
    void adminCanRecheckAndGrantAccessAfterTheOtherUserEnrolls() {
        var admin = firstAdmin();
        var member = account(false);
        String path = "users/" + member.id();
        assertThat(read(admin, path).get("twoFactor").asBoolean()).isFalse();
        admin.browser().post("admin/" + path, Map.of("action", "PROMOTE", "code", proof(admin)), 409);

        enroll(member);
        var updated = read(admin, path);
        assertThat(updated.get("twoFactor").asBoolean()).isTrue();
        assertThat(updated.get("role").asString()).isEqualTo("USER");
        admin.browser().post("admin/" + path, Map.of("action", "PROMOTE", "code", proof(admin)), 200);

        assertThat(read(admin, path).get("role").asString()).isEqualTo("ADMIN");
        assertThat(admin.browser().session().get("user").get("role").asString()).isEqualTo("ADMIN");
        assertThat(member.browser().session().get("user").isNull()).isTrue();
    }

    @Test
    void everyAdminCanManageOthersButCannotRemoveTheirOwnAccess() {
        var first = firstAdmin();
        var second = account(true);
        var regular = account(true);
        var b = second.browser();
        change(first, first, "DEMOTE", 403);
        change(first, second, "PROMOTE", 200);
        assertThat(b.session().get("user").isNull()).isTrue();
        b.post("auth/login", Map.of("email", second.email(), "password", PASSWORD), 200);
        b.post("auth/two-factor", Map.of("method", "authenticator", "code", proof(second)), 200);
        assertThat(b.get("/api/admin/users").statusCode()).isEqualTo(403);
        b.post("account/admin/unlock", Map.of("code", proof(second)), 200);
        assertThat(read(second, "users?status=staff").get("total").asInt()).isEqualTo(2);

        change(second, first, "BLOCK", 409);
        change(second, first, "TRANSFER", 400);
        change(second, regular, "PROMOTE", 200);
        assertThat(read(second, "users/" + regular.id()).get("role").asString()).isEqualTo("ADMIN");
        change(second, regular, "DEMOTE", 200);
        change(second, first, "DEMOTE", 200);
        assertThat(first.browser().get("/api/admin/users").statusCode()).isEqualTo(401);
        assertThat(users.findById(first.id()).orElseThrow().role()).isEqualTo(User.Role.USER);
        assertThat(read(second, "users?status=staff").get("total").asInt()).isOne();
        change(second, second, "DEMOTE", 403);
        assertThat(read(second, "users/" + second.id()).get("role").asString()).isEqualTo("ADMIN");
    }

    private Map<String, Object> app(Account admin) {
        var form = new HashMap<String, Object>();
        form.put("name", "Test app");
        form.put("website", "https://test.example.com");
        form.put("callback", CALLBACK);
        form.put("scopes", List.of("openid", "profile", "email"));
        form.put("code", proof(admin));
        return form;
    }

    private String authorization(String id, String callback) throws Exception {
        String challenge = Base64.getUrlEncoder().withoutPadding().encodeToString(
                MessageDigest.getInstance("SHA-256").digest(VERIFIER.getBytes(UTF_8)));
        return "/oauth2/authorize?client_id=" + id + "&redirect_uri=" + encode(callback)
                + "&response_type=code&scope=openid%20profile%20email&state=" + UUID.randomUUID()
                + "&nonce=admin-test&code_challenge_method=S256&code_challenge=" + challenge;
    }

    private HttpResponse<String> exchange(String code, String id, String secret, String callback) {
        return new Browser(port).send("/oauth2/token", "grant_type=authorization_code&code=" + encode(code)
                + "&code_verifier=" + VERIFIER + "&redirect_uri=" + encode(callback),
                Map.of("Content-Type", "application/x-www-form-urlencoded", "Authorization", basic(id, secret)));
    }

    @Test
    void enforcesRegistrationPolicyCsrfAndFreshProof() {
        var admin = firstAdmin();
        var ordinary = account(false);
        var form = app(admin);
        ordinary.browser().post("admin/applications", form, 403);
        admin.browser().csrf = "invalid";
        admin.browser().post("admin/applications", form, 403);
        admin.browser().session();
        for (String bad : List.of("http://example.test/app", "https://foo:password@example.com/",
                CALLBACK + "*", CALLBACK + "#anchor", CALLBACK + ",https://untrusted.example")) {
            form.put("callback", bad);
            admin.browser().post("admin/applications", form, 400);
        }
        form.put("callback", CALLBACK);
        form.put("scopes", List.of("openid", "admin"));
        admin.browser().post("admin/applications", form, 400);
        form.put("scopes", List.of("openid"));
        form.put("logo", "data:image/svg+xml,<svg/>");
        admin.browser().post("admin/applications", form, 400);
        form.remove("logo");
        long before = read(admin, "applications").get("total").asLong();
        admin.browser().post("admin/applications", form, 200);
        admin.browser().post("admin/applications", form, 400);
        assertThat(read(admin, "applications").get("total").asLong()).isEqualTo(before + 1);
    }

    @Test
    void appChangesTakeEffectImmediatelyAndRotateOnlyTheIntendedSecret() throws Exception {
        var admin = firstAdmin();
        Browser b = admin.browser();
        var result = b.post("admin/applications", app(admin), 200);
        String secret = result.get("secret").asString();
        var info = result.get("application");
        String id = info.get("id").asString();
        String endpoint = "admin/applications/" + id;
        assertThat(id).startsWith("ca_");
        assertThat(info.get("enabled").asBoolean()).isTrue();
        assertThat(read(admin, "applications").toString()).doesNotContain(secret, "$argon", "secret");
        assertThat(read(admin, "applications/" + id).toString()).doesNotContain(secret);
        String hash = db.sql("SELECT client_secret FROM oauth2_registered_client WHERE client_id=?")
                .param(id).query(String.class).single();
        assertThat(hash).startsWith("$argon2id$");
        assertThat(passwords.matches(secret, hash)).isTrue();
        Browser guest = new Browser(port);
        String request = authorization(id, CALLBACK);
        guest.flow = params(location(guest.get(request))).get("flow");
        assertThat(guest.session().get("application").get("name").asString()).isEqualTo("Test app");
        String code = params(location(b.get(request))).get("code");
        var grant = b.read(exchange(code, id, secret, CALLBACK), 200);
        var claims = SignedJWT.parse(grant.get("id_token").asString()).getJWTClaimsSet();
        assertThat(claims.getSubject()).isEqualTo(admin.id());
        assertThat(claims.getClaims()).doesNotContainKeys("role", "adminUntil");
        String stale = params(location(b.get(request))).get("code");
        var rotation = b.post(endpoint + "/status", Map.of("action", "ROTATE", "revision", 1, "code", proof(admin)), 200);
        String next = rotation.get("secret").asString();
        assertThat(next).isNotEqualTo(secret);
        assertThat(guest.session().has("application")).isFalse();
        assertThat(exchange(stale, id, next, CALLBACK).statusCode()).isEqualTo(400);
        String fresh = params(location(b.get(request))).get("code");
        assertThat(exchange(fresh, id, secret, CALLBACK).statusCode()).isEqualTo(401);
        assertThat(exchange(fresh, id, next, CALLBACK).statusCode()).isEqualTo(200);
        var edited = app(admin);
        edited.put("name", "Renamed");
        edited.put("callback", CALLBACK + "-new");
        edited.put("revision", 2);
        var saved = b.post(endpoint, edited, 200);
        assertThat(saved.has("secret")).isFalse();
        assertThat(saved.get("application").get("name").asString()).isEqualTo("Renamed");
        assertThat(b.get(request).statusCode()).isEqualTo(400);
        String updated = authorization(id, CALLBACK + "-new");
        var newCode = params(location(b.get(updated))).get("code");
        assertThat(exchange(newCode, id, next, CALLBACK + "-new").statusCode()).isEqualTo(200);
        edited.put("code", proof(admin));
        b.post(endpoint, edited, 409);
        b.post(endpoint + "/status", Map.of("action", "DISABLE", "revision", 3, "code", proof(admin)), 200);
        assertThat(b.get(updated).statusCode()).isEqualTo(400);
        b.post(endpoint + "/status", Map.of("action", "ENABLE", "revision", 4, "code", proof(admin)), 200);
        assertThat(b.get(updated).statusCode()).isEqualTo(302);
        assertThat(read(admin, "activity").toString()).doesNotContain(secret, next, hash, "authorize?");
    }
}
