package me.chetqn.auth.security;

import java.nio.charset.StandardCharsets;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeAuthenticationToken;
import org.springframework.transaction.support.TransactionTemplate;

// Spring validates redirect, client, PKCE and token lifetime. Serialize exchange of the same
// code so simultaneous requests cannot both read the original unconsumed authorization.
public final class CodeExchangeProvider implements AuthenticationProvider {
    private final AuthenticationProvider delegate;
    private final JdbcClient db;
    private final TransactionTemplate tx;

    public CodeExchangeProvider(AuthenticationProvider delegate, JdbcClient db, TransactionTemplate tx) {
        this.delegate = delegate;
        this.db = db;
        this.tx = tx;
    }

    @Override
    public Authentication authenticate(Authentication authentication) {
        var grant = (OAuth2AuthorizationCodeAuthenticationToken) authentication;
        var result = tx.execute(status -> {
            db.sql("SELECT id FROM oauth2_authorization WHERE authorization_code_value = ? FOR UPDATE")
                    .param(grant.getCode().getBytes(StandardCharsets.UTF_8)).query(String.class).optional();
            try {
                return new Exchange(delegate.authenticate(grant), null);
            }
            catch (OAuth2AuthenticationException ex) {
                // Preserve Spring's revocation of the earlier access token on detected code reuse.
                return new Exchange(null, ex);
            }
        });
        if (result.failure() != null) throw result.failure();
        return result.authentication();
    }

    private record Exchange(Authentication authentication, OAuth2AuthenticationException failure) {}

    @Override
    public boolean supports(Class<?> authentication) {
        return delegate.supports(authentication);
    }
}
