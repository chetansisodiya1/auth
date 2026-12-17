package me.chetqn.auth.config;

import java.util.List;
import java.util.Map;

import me.chetqn.auth.security.CodeExchangeProvider;
import me.chetqn.auth.security.RateLimits;
import me.chetqn.auth.security.RequestGuard;
import me.chetqn.auth.service.AuthorizationService;
import me.chetqn.auth.service.SessionService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.oauth2.server.authorization.JdbcOAuth2AuthorizationConsentService;
import org.springframework.security.oauth2.server.authorization.JdbcOAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationConsentService;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeAuthenticationProvider;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.settings.AuthorizationServerSettings;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.security.SpringSessionBackedSessionRegistry;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.transaction.support.TransactionTemplate;

@Configuration(proxyBeanMethods = false)
public class AuthorizationServerConfig {
    @Bean
    OAuth2AuthorizationService authorizationStore(JdbcTemplate jdbc, RegisteredClientRepository clients) {
        return new JdbcOAuth2AuthorizationService(jdbc, clients);
    }

    @Bean
    OAuth2AuthorizationConsentService consentStore(JdbcTemplate jdbc, RegisteredClientRepository clients) {
        return new JdbcOAuth2AuthorizationConsentService(jdbc, clients);
    }

    @Bean
    SessionRegistry sessionRegistry(FindByIndexNameSessionRepository<?> sessions) {
        return new SpringSessionBackedSessionRegistry<>(sessions);
    }

    @Bean
    AuthorizationServerSettings issuer(AuthProperties config) {
        return AuthorizationServerSettings.builder().issuer(config.origin().toString()).build();
    }

    @Bean
    @Order(1)
    SecurityFilterChain protocol(HttpSecurity http, RegisteredClientRepository clients, SessionService sessions,
                                 AuthorizationService flows, RateLimits limits, JdbcClient db,
                                 TransactionTemplate tx) throws Exception {
        var bearer = new BearerTokenAuthenticationConverter();
        http.oauth2AuthorizationServer(server -> {
            http.securityMatcher(server.getEndpointsMatcher());
            server.tokenEndpoint(token -> token.authenticationProviders(providers ->
                    providers.replaceAll(provider -> provider instanceof OAuth2AuthorizationCodeAuthenticationProvider
                            ? new CodeExchangeProvider(provider, db, tx) : provider)));
            server.authorizationServerMetadataEndpoint(endpoint -> endpoint
                    .authorizationServerMetadataCustomizer(builder -> builder.claims(AuthorizationServerConfig::metadata)));
            server.oidc(oidc -> oidc.providerConfigurationEndpoint(endpoint -> endpoint
                    .providerConfigurationCustomizer(builder -> builder.claims(claims -> {
                        metadata(claims);
                        claims.put("id_token_signing_alg_values_supported", List.of("ES256"));
                        claims.remove("end_session_endpoint");
                    }))));
        });
        http.addFilterAfter(new RequestGuard(sessions, limits, clients), SecurityContextHolderFilter.class)
                .requestCache(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .oauth2ResourceServer(resource -> resource.jwt(Customizer.withDefaults())
                        .authenticationConverter(req -> "/userinfo".equals(req.getServletPath()) ? bearer.convert(req) : null))
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                .exceptionHandling(errors -> errors.authenticationEntryPoint((req, res, exception) -> {
                    if (!"/oauth2/authorize".equals(req.getServletPath())) {
                        RequestGuard.reject(res, 401, "Authentication required.");
                        return;
                    }
                    if ("none".equals(req.getParameter("prompt"))) {
                        var location = org.springframework.web.util.UriComponentsBuilder
                                .fromUriString(req.getParameter("redirect_uri"))
                                .queryParam("error", "login_required").queryParam("state", "{state}")
                                .encode().buildAndExpand(req.getParameter("state")).toUriString();
                        res.sendRedirect(location);
                        return;
                    }
                    res.sendRedirect("/sign-in?flow=" + flows.park(req));
                }));
        return http.build();
    }

    private static void metadata(Map<String, Object> claims) {
        claims.remove("tls_client_certificate_bound_access_tokens");
        claims.remove("dpop_signing_alg_values_supported");
        claims.put("scopes_supported", List.of("openid", "profile", "email"));
        claims.put("grant_types_supported", List.of("authorization_code"));
        claims.put("token_endpoint_auth_methods_supported", List.of("client_secret_basic"));
        claims.put("revocation_endpoint_auth_methods_supported", List.of("client_secret_basic"));
        claims.put("introspection_endpoint_auth_methods_supported", List.of("client_secret_basic"));
        claims.put("code_challenge_methods_supported", List.of("S256"));
    }
}
