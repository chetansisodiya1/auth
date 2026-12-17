package me.chetqn.auth.service;

import java.time.Instant;
import java.util.Set;

import me.chetqn.auth.config.AuthProperties;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.server.authorization.client.JdbcRegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.settings.ClientSettings;
import org.springframework.security.oauth2.server.authorization.settings.TokenSettings;
import org.springframework.stereotype.Repository;

// The authorization server can see only active, administrator-registered clients.
@Repository
public class ClientRegistry implements RegisteredClientRepository {
    private final JdbcRegisteredClientRepository stored;
    private final JdbcClient db;
    private final AuthProperties config;

    public ClientRegistry(JdbcTemplate template, JdbcClient db, AuthProperties config) {
        this.stored = new JdbcRegisteredClientRepository(template);
        this.db = db;
        this.config = config;
    }

    @Override
    public RegisteredClient findById(String id) {
        return enabled(id) ? stored.findById(id) : null;
    }

    @Override
    public RegisteredClient findByClientId(String clientId) {
        var client = stored.findByClientId(clientId);
        return client != null && enabled(client.getId()) ? client : null;
    }

    private boolean enabled(String id) {
        return db.sql("SELECT EXISTS(SELECT 1 FROM managed_applications WHERE registered_id = ? AND enabled)")
                .param(id).query(Boolean.class).single();
    }

    @Override
    public void save(RegisteredClient client) {
        stored.save(client);
    }

    public RegisteredClient build(String id, String clientId, String name, String callback, Set<String> scopes,
                                  String hash, Instant issued) {
        return RegisteredClient.withId(id)
                .clientId(clientId).clientName(name).clientSecret(hash).clientIdIssuedAt(issued)
                .clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_BASIC)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri(callback).scopes(set -> set.addAll(scopes))
                .clientSettings(ClientSettings.builder().requireProofKey(true).requireAuthorizationConsent(false).build())
                .tokenSettings(TokenSettings.builder().authorizationCodeTimeToLive(config.codeLifetime())
                        .accessTokenTimeToLive(config.tokenLifetime()).idTokenSignatureAlgorithm(SignatureAlgorithm.ES256)
                        .reuseRefreshTokens(false).build())
                .build();
    }
}
