package me.chetqn.auth.security;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;

import static org.assertj.core.api.Assertions.*;
import static me.chetqn.auth.security.GitHubUserService.*;

class GitHubUserServiceTest {
    @Test
    void usesOnlyVerifiedPrimaryAddresses() {
        var secondary = new Address("secondary@example.com", true, false);
        var unverified = new Address("pending@example.com", false, true);
        var valid = new Address("private@example.com", true, true);
        assertThat(primary(new Address[]{secondary, unverified, valid})).isEqualTo(valid.email());
        assertThatThrownBy(() -> primary(new Address[]{unverified, secondary}))
                .isInstanceOf(OAuth2AuthenticationException.class);
    }
}
