package me.chetqn.auth.config;

import java.net.URI;
import java.util.List;
import me.chetqn.auth.service.ApplicationService;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class ConfigurationTest {
    private static final URI ORIGIN = URI.create("https://auth.example.com");
    private static final String SECRET = UUID.randomUUID().toString();

    @Test
    void productionRequiresHttpsAndMailCredentials() throws Exception {
        var config = mock(AuthProperties.class);
        when(config.origin()).thenReturn(ORIGIN);
        var env = new MockEnvironment().withProperty("spring.mail.host", "mail.example.com")
                .withProperty("spring.mail.username", "test").withProperty("spring.mail.password", "")
                .withProperty("auth.from", "sender@example.com");
        var check = new BeanConfig().productionChecks(config, env);
        assertThatThrownBy(check::afterPropertiesSet).hasMessageContaining("spring.mail.password");
        env.setProperty("spring.mail.password", SECRET);
        check.afterPropertiesSet();
        when(config.origin()).thenReturn(URI.create("http://localhost:5173"));
        assertThatThrownBy(check::afterPropertiesSet).hasMessageContaining("HTTPS");
    }

    @Test
    void validatesAdminApplicationUrls() {
        assertThat(ApplicationService.validUrl("https://notes.example.com/callback", false)).isTrue();
        assertThat(ApplicationService.validUrl("http://127.0.0.1:9101/callback", true)).isTrue();
        assertThat(ApplicationService.validUrl("http://127.0.0.1:9101/callback", false)).isFalse();
        for (String uri : List.of("https://user@example.com/", "http://app.example.com/", "https://example.com/#x",
                "https://example.com/*", "https://example.com/,", "https://example.com:99999", "javascript:alert(1)")) {
            assertThat(ApplicationService.validUrl(uri, true)).isFalse();
        }
    }

    @Test
    void providersAreOptionalWithExplicitOriginAndVerifiedProfileEndpoints() {
        assertThatThrownBy(() -> new AuthProperties.Provider("incomplete", ""))
                .isInstanceOf(IllegalArgumentException.class);
        var config = mock(AuthProperties.class);
        when(config.origin()).thenReturn(ORIGIN);
        when(config.google()).thenReturn(new AuthProperties.Provider("", ""));
        when(config.github()).thenReturn(new AuthProperties.Provider("", ""));
        var login = new OAuthClientConfig();
        assertThat(login.providers(config).findByRegistrationId("google")).isNull();
        when(config.google()).thenReturn(new AuthProperties.Provider("client-google", SECRET));
        when(config.github()).thenReturn(new AuthProperties.Provider("client-github", SECRET));
        var providers = login.providers(config);
        var google = providers.findByRegistrationId("google");
        assertThat(google.getRedirectUri()).isEqualTo(ORIGIN + "/login/oauth2/code/google");
        assertThat(google.getProviderDetails().getIssuerUri()).isEqualTo("https://accounts.google.com");
        assertThat(google.getProviderDetails().getTokenUri()).isEqualTo("https://oauth2.googleapis.com/token");
        assertThat(google.getProviderDetails().getUserInfoEndpoint().getUri())
                .isEqualTo("https://openidconnect.googleapis.com/v1/userinfo");
        var github = providers.findByRegistrationId("github");
        assertThat(github.getRedirectUri()).isEqualTo(ORIGIN + "/login/oauth2/code/github");
        assertThat(github.getScopes()).containsExactlyInAnyOrder("read:user", "user:email");
        assertThat(github.getClientAuthenticationMethod()).isEqualTo(ClientAuthenticationMethod.CLIENT_SECRET_POST);
    }
}
