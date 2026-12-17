package me.chetqn.auth;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import jakarta.mail.internet.MimeMessage;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import tools.jackson.databind.json.JsonMapper;

import static java.nio.charset.StandardCharsets.UTF_8;

// Only compiled in tests. Spring still performs its actual authorization-code exchange,
// OIDC signature/nonce validation and provider UserInfo calls over loopback HTTP.
@TestConfiguration(proxyBeanMethods = false)
class LocalProviders implements AutoCloseable {
    private final HttpServer server;
    private final String origin;
    private final RSAKey signing;
    private final JsonMapper mapper = new JsonMapper();
    final BlockingQueue<MimeMessage> mailbox = new LinkedBlockingQueue<>();
    volatile String googleNonce;
    volatile String googleEmail;
    volatile String googleSubject;
    volatile boolean githubVerified = true;
    volatile String githubEmail;
    volatile long githubSubject;

    LocalProviders() throws Exception {
        signing = new RSAKeyGenerator(2048).keyID("test-key").generate();
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        origin = "http://127.0.0.1:" + server.getAddress().getPort();
        server.createContext("/google/token", exchange -> {
            try {
                var jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(signing.getKeyID()).build(),
                        new JWTClaimsSet.Builder().issuer(origin).audience("test-google")
                                .subject(googleSubject).issueTime(new Date()).expirationTime(Date.from(Instant.now().plusSeconds(300)))
                                .claim("nonce", googleNonce).claim("email", googleEmail).claim("email_verified", true)
                                .claim("name", "Google User").build());
                jwt.sign(new RSASSASigner(signing));
                json(exchange, Map.of("access_token", UUID.randomUUID().toString(), "token_type", "Bearer",
                        "expires_in", 300, "scope", "openid email profile", "id_token", jwt.serialize()));
            }
            catch (Exception ex) {
                exchange.sendResponseHeaders(500, -1);
                exchange.close();
            }
        });
        server.createContext("/keys", exchange -> json(exchange, new JWKSet(signing.toPublicJWK()).toJSONObject()));
        server.createContext("/google/user", exchange -> json(exchange, Map.of("sub", googleSubject,
                "email", googleEmail, "email_verified", true, "name", "Google User")));
        server.createContext("/github/token", exchange -> json(exchange, Map.of("access_token", "provider-test-only",
                "token_type", "bearer", "scope", "read:user user:email", "expires_in", 300)));
        server.createContext("/github/user", exchange -> json(exchange, Map.of("id", githubSubject, "name", "GitHub User")));
        server.createContext("/github/user/emails", exchange -> json(exchange, List.of(
                Map.of("email", "secondary@example.com", "primary", false, "verified", true),
                Map.of("email", githubEmail, "primary", true, "verified", githubVerified, "visibility", "private"))));
        server.start();
    }

    private void json(HttpExchange exchange, Object value) throws IOException {
        try (exchange) {
            exchange.getRequestBody().readAllBytes();
            byte[] data = mapper.writeValueAsString(value).getBytes(UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, data.length);
            exchange.getResponseBody().write(data);
        }
    }

    @Bean
    @Primary
    ClientRegistrationRepository testProviders() {
        var google = CommonOAuth2Provider.GOOGLE.getBuilder("google")
                .clientId("test-google").clientSecret("test-only")
                .authorizationUri(origin + "/google/login").tokenUri(origin + "/google/token")
                .issuerUri(origin).jwkSetUri(origin + "/keys").userInfoUri(origin + "/google/user").build();
        var github = CommonOAuth2Provider.GITHUB.getBuilder("github")
                .clientId("test-github").clientSecret("test-only").scope("read:user", "user:email")
                .clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_POST)
                .authorizationUri(origin + "/github/login").tokenUri(origin + "/github/token")
                .userInfoUri(origin + "/github/user").build();
        return Map.of("google", google, "github", github)::get;
    }

    @Bean
    @Primary
    JavaMailSender mail() {
        return new JavaMailSenderImpl() {
            @Override
            public void send(MimeMessage... messages) {
                mailbox.addAll(List.of(messages));
            }
        };
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
