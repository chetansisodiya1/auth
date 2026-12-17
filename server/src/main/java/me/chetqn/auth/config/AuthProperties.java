package me.chetqn.auth.config;

import java.net.URI;
import java.time.Duration;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("auth")
public record AuthProperties(
        URI origin, String masterKey, String signingKey, String previousPublicKey, String from,
        Provider google, Provider github,
        Duration emailLifetime, Duration resendDelay, Duration resetLifetime, Duration challengeLifetime,
        Duration maxLifetime, Duration recentLogin, Duration codeLifetime, Duration tokenLifetime) {

    public AuthProperties {
        if (!validUrl(origin) || !origin.getRawPath().isEmpty() || origin.getQuery() != null) {
            throw new IllegalArgumentException("AUTH_ORIGIN must be a bare HTTPS origin or a loopback development origin");
        }
    }

    public record Provider(String clientId, String clientSecret) {
        public Provider {
            if (clientId.isBlank() != clientSecret.isBlank()) {
                throw new IllegalArgumentException("Configure both provider credentials, or leave both empty");
            }
        }

        public boolean enabled() {
            return !clientId.isBlank();
        }
    }

    public static boolean validUrl(URI url) {
        return url != null && url.getHost() != null && url.getUserInfo() == null && url.getFragment() == null
                && ("https".equals(url.getScheme()) || ("http".equals(url.getScheme())
                && List.of("localhost", "127.0.0.1", "[::1]").contains(url.getHost())));
    }
}
