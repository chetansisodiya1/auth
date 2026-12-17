package me.chetqn.auth.security;

import java.io.IOException;
import java.time.Duration;
import java.util.Arrays;
import java.util.Set;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.service.SessionService;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.web.filter.OncePerRequestFilter;

public final class RequestGuard extends OncePerRequestFilter {
    private static final Set<String> ALLOWED = Set.of("client_id", "state", "nonce", "redirect_uri", "scope",
            "response_type", "code_challenge", "code_challenge_method", "prompt");
    private final SessionService sessions;
    private final RateLimits limits;
    private final RegisteredClientRepository clients;

    public RequestGuard(SessionService sessions, RateLimits limits, RegisteredClientRepository clients) {
        this.sessions = sessions;
        this.limits = limits;
        this.clients = clients;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws IOException, ServletException {
        String path = req.getServletPath();
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Referrer-Policy", "no-referrer");
        if (path.startsWith("/api/") && req.getContentLengthLong() > JsonBodyLimit.MAX_BYTES) {
            reject(res, 413, JsonBodyLimit.TOO_LARGE);
            return;
        }
        if (path.equals("/connect/logout")) {
            reject(res, 404, "Use your account to sign out.");
            return;
        }
        try {
            if (!path.startsWith("/actuator/")) {
                limits.check("http", req.getRemoteAddr(), 240, Duration.ofMinutes(1));
            }
            if ("POST".equals(req.getMethod()) && path.startsWith("/api/")) {
                limits.check("form", req.getRemoteAddr(), 60, Duration.ofMinutes(1));
            }
            if (path.equals("/oauth2/authorize") && !validAuthorization(req)) {
                reject(res, 400, "Invalid authorization request.");
                return;
            }
            sessions.checkSession(req);
        }
        catch (ApiException ex) {
            reject(res, ex.status(), ex.getMessage());
            return;
        }
        chain.doFilter(req, res);
    }

    // Apply our first-party policy in addition to Spring's protocol checks. In particular,
    // loopback callbacks must match the configured port exactly, even during development.
    private boolean validAuthorization(HttpServletRequest req) {
        if (!"GET".equals(req.getMethod()) || req.getQueryString() == null || req.getQueryString().length() > 4096
                || !ALLOWED.containsAll(req.getParameterMap().keySet())
                || req.getParameterMap().values().stream().anyMatch(values -> values.length != 1)
                || !"code".equals(req.getParameter("response_type"))
                || !"S256".equals(req.getParameter("code_challenge_method"))
                || !matches(req, "code_challenge", "[a-zA-Z0-9_-]{43}")
                || !matches(req, "state", "[!-~]{1,256}") || !matches(req, "nonce", "[!-~]{1,256}")
                || !matches(req, "client_id", "[a-z0-9_-]{1,64}")
                || !matches(req, "scope", "[a-z ]{1,128}")
                || !Arrays.asList(req.getParameter("scope").split(" ")).contains("openid")
                || (req.getParameter("prompt") != null && !"none".equals(req.getParameter("prompt")))) {
            return false;
        }
        var client = clients.findByClientId(req.getParameter("client_id"));
        String callback = req.getParameter("redirect_uri");
        return client != null && callback != null && client.getRedirectUris().contains(callback)
                && client.getScopes().containsAll(Arrays.asList(req.getParameter("scope").split(" ")));
    }

    private static boolean matches(HttpServletRequest request, String name, String pattern) {
        String value = request.getParameter(name);
        return value != null && value.matches(pattern);
    }

    public static void reject(HttpServletResponse response, int status, String safeMessage) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.setHeader("Cache-Control", "no-store");
        response.getWriter().write("{\"message\":\"" + safeMessage + "\"}");
    }
}
