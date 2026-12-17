package me.chetqn.auth.config;

import java.time.Clock;

import org.springframework.beans.factory.InitializingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

@Configuration(proxyBeanMethods = false)
public class BeanConfig {
    @Bean
    @Profile("prod")
    InitializingBean productionChecks(AuthProperties config, Environment environment) {
        return () -> {
            if (!"https".equals(config.origin().getScheme())) {
                throw new IllegalStateException("Production requires an HTTPS issuer");
            }
            for (String key : new String[]{"spring.mail.host", "spring.mail.username", "spring.mail.password", "auth.from"}) {
                if (environment.getRequiredProperty(key).isBlank()) {
                    throw new IllegalStateException("Missing production mail setting: " + key);
                }
            }
        };
    }

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new Argon2PasswordEncoder(16, 32, 1, 19456, 2);
    }

    @Bean
    HttpSessionSecurityContextRepository contextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    HttpSessionCsrfTokenRepository csrfRepository() {
        return new HttpSessionCsrfTokenRepository();
    }
}
