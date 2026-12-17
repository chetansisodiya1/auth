package me.chetqn.auth.config;

import me.chetqn.auth.security.RateLimits;
import me.chetqn.auth.security.RequestGuard;
import me.chetqn.auth.service.SessionService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

@Configuration(proxyBeanMethods = false)
public class SecurityConfig {
    @Bean
    @Order(3)
    SecurityFilterChain application(HttpSecurity http, HttpSessionCsrfTokenRepository csrf,
                                    HttpSessionSecurityContextRepository contexts, SessionService sessions,
                                    RegisteredClientRepository clients, RateLimits limits) throws Exception {
        http.addFilterAfter(new RequestGuard(sessions, limits, clients), SecurityContextHolderFilter.class)
                .requestCache(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .securityContext(context -> context.securityContextRepository(contexts))
                .csrf(protection -> protection.csrfTokenRepository(csrf)
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/session", "/api/auth/logout", "/actuator/health", "/actuator/health/**",
                                "/error").permitAll()
                        .requestMatchers("/api/auth/**").anonymous()
                        .requestMatchers("/api/admin/**").access((authentication, ctx) ->
                                new AuthorizationDecision(sessions.adminAllowed(ctx.getRequest())))
                        .requestMatchers("/api/account/**", "/oauth2/continue").hasRole("USER")
                        .anyRequest().denyAll())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((req, res, ex) -> RequestGuard.reject(res, 401, "Please sign in again."))
                        .accessDeniedHandler((req, res, ex) -> RequestGuard.reject(res, 403, "Your session changed. Please try again.")));
        return http.build();
    }
}
