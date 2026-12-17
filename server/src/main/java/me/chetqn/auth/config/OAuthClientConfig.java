package me.chetqn.auth.config;

import java.io.IOException;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.security.GitHubUserService;
import me.chetqn.auth.security.ProviderRequests;
import me.chetqn.auth.security.RateLimits;
import me.chetqn.auth.security.RequestGuard;
import me.chetqn.auth.service.ActivityService;
import me.chetqn.auth.service.AuthorizationService;
import me.chetqn.auth.service.ProviderLinkService;
import me.chetqn.auth.service.SessionService;
import me.chetqn.auth.service.SocialLoginService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizedClientRepository;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration(proxyBeanMethods = false)
public class OAuthClientConfig {
    @Bean
    ClientRegistrationRepository providers(AuthProperties config) {
        Map<String, ClientRegistration> providers = new HashMap<>();
        if (config.google().enabled()) {
            providers.put("google", CommonOAuth2Provider.GOOGLE.getBuilder("google")
                    .clientId(config.google().clientId()).clientSecret(config.google().clientSecret())
                    .tokenUri("https://oauth2.googleapis.com/token")
                    .userInfoUri("https://openidconnect.googleapis.com/v1/userinfo")
                    .redirectUri(config.origin() + "/login/oauth2/code/google").build());
        }
        if (config.github().enabled()) {
            providers.put("github", CommonOAuth2Provider.GITHUB.getBuilder("github")
                    .clientId(config.github().clientId()).clientSecret(config.github().clientSecret())
                    .clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_POST)
                    .scope("read:user", "user:email").redirectUri(config.origin() + "/login/oauth2/code/github").build());
        }
        return providers::get;
    }

    @Bean
    @Order(2)
    SecurityFilterChain providerLogin(HttpSecurity http, ClientRegistrationRepository providers,
                                      SocialLoginService social, SessionService sessions,
                                      ProviderRequests requests, ProviderLinkService links, RateLimits limits,
                                      ActivityService activity) throws Exception {
        // This chain has a request-only security context. A provider identity must never
        // become a central login before the optional second factor has been consumed.
        http.securityMatcher("/oauth2/authorization/**", "/login/oauth2/code/**")
                .securityContext(context -> context.securityContextRepository(new RequestAttributeSecurityContextRepository()))
                .addFilterAfter(new ProviderGuard(providers, limits), SecurityContextHolderFilter.class)
                .requestCache(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                .oauth2Login(login -> login.loginPage("/sign-in")
                        .clientRegistrationRepository(providers)
                        .authorizedClientRepository(new DiscardTokens())
                        .authorizationEndpoint(endpoint -> endpoint.authorizationRequestRepository(requests))
                        .userInfoEndpoint(info -> info.userService(new GitHubUserService()))
                        .failureHandler((req, res, ex) -> {
                            if (centralLogin(req)) {
                                res.sendRedirect(ProviderRequests.expiredLink(req)
                                        ? "/security?link=expired" : "/security?link=failed");
                                return;
                            }
                            activity.failed(null, "provider");
                            res.sendRedirect(ProviderRequests.destination(req, "/sign-in?error=provider"));
                        })
                        .successHandler((req, res, authentication) -> {
                            SecurityContextHolder.clearContext();
                            var target = ProviderRequests.linkTarget(req);
                            if (target != null) {
                                try {
                                    links.review(target, (OAuth2AuthenticationToken) authentication, req.getSession());
                                    res.sendRedirect("/security?link=review");
                                }
                                catch (ApiException ex) {
                                    String reason = switch (ex.status()) {
                                        case 400 -> "mismatch";
                                        case 409 -> "conflict";
                                        case 403, 410 -> "expired";
                                        default -> "failed";
                                    };
                                    res.sendRedirect("/security?link=" + reason);
                                }
                                return;
                            }
                            String destination;
                            try {
                                var result = social.signIn((OAuth2AuthenticationToken) authentication);
                                sessions.begin(result, ((OAuth2AuthenticationToken) authentication)
                                        .getAuthorizedClientRegistrationId(), req, res);
                                destination = result.user() == null ? "/two-step-verification" : "/dashboard";
                            }
                            catch (ApiException ex) {
                                activity.failed(null, "provider");
                                destination = ex.status() == 409 ? "/sign-in?error=existing" : "/sign-in?error=provider";
                            }
                            catch (org.springframework.dao.DataIntegrityViolationException ex) {
                                destination = "/sign-in?error=provider";
                            }
                            res.sendRedirect(ProviderRequests.destination(req, destination));
                        }));
        return http.build();
    }

    private static boolean centralLogin(HttpServletRequest request) {
        var session = request.getSession(false);
        return session != null && session.getAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY) != null;
    }

    private static final class ProviderGuard extends OncePerRequestFilter {
        private final ClientRegistrationRepository providers;
        private final RateLimits limits;

        private ProviderGuard(ClientRegistrationRepository providers, RateLimits limits) {
            this.providers = providers;
            this.limits = limits;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                throws ServletException, IOException {
            res.setHeader("Referrer-Policy", "no-referrer");
            res.setHeader("Cache-Control", "no-store");
            try {
                limits.check("provider", req.getRemoteAddr(), 40, Duration.ofMinutes(5));
            }
            catch (ApiException limited) {
                RequestGuard.reject(res, limited.status(), limited.getMessage());
                return;
            }
            String flow = req.getParameter("flow");
            String suffix = AuthorizationService.valid(flow) ? "&flow=" + flow : "";
            String path = req.getServletPath();
            String name = path.substring(path.lastIndexOf('/') + 1);
            if (!"GET".equals(req.getMethod()) || providers.findByRegistrationId(name) == null) {
                res.sendRedirect("/sign-in?error=unavailable" + suffix);
                return;
            }
            if (centralLogin(req) && path.startsWith("/oauth2/authorization/")) {
                res.sendRedirect("/dashboard" + (suffix.isEmpty() ? "" : "?flow=" + flow));
                return;
            }
            chain.doFilter(req, res);
        }
    }

    // Login is the only use for upstream tokens. Do not retain them in HTTP sessions or a shared cache.
    private static final class DiscardTokens implements OAuth2AuthorizedClientRepository {
        @Override
        public <T extends OAuth2AuthorizedClient> T loadAuthorizedClient(String id, Authentication auth,
                                                                       HttpServletRequest request) { return null; }
        @Override
        public void saveAuthorizedClient(OAuth2AuthorizedClient client, Authentication auth,
                                         HttpServletRequest request, HttpServletResponse response) {}
        @Override
        public void removeAuthorizedClient(String id, Authentication auth,
                                           HttpServletRequest request, HttpServletResponse response) {}
    }
}
