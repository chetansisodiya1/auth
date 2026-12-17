package me.chetqn.auth.service;

import java.time.Clock;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Responses;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.security.Secrets;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthorizationService {
    private static final String BROWSER = "oauth.browser";
    private final JdbcClient db;
    private final Secrets secrets;
    private final AuthProperties config;
    private final Clock clock;

    public AuthorizationService(JdbcClient db, Secrets secrets, AuthProperties config, Clock clock) {
        this.db = db;
        this.secrets = secrets;
        this.config = config;
        this.clock = clock;
    }

    // Called only after exact callback validation and Spring's authorization request pre-validation.
    public String park(HttpServletRequest request) {
        HttpSession session = request.getSession();
        if (session.getAttribute(BROWSER) == null) session.setAttribute(BROWSER, secrets.token());
        String id = secrets.token();
        db.sql("""
                INSERT INTO authorization_requests (id, browser_digest, client_id, request_query, expires_at)
                VALUES (?, ?, ?, ?, ?)
                """).params(id, binding(session), request.getParameter("client_id"), request.getQueryString(),
                        clock.millis() + config.challengeLifetime().toMillis()).update();
        return id;
    }

    public Responses.Application app(HttpServletRequest request) {
        String flow = request.getHeader("X-Auth-Flow");
        if (!valid(flow) || request.getSession(false) == null || request.getSession().getAttribute(BROWSER) == null) {
            return null;
        }
        return db.sql("""
                SELECT c.client_id, c.client_name, a.logo
                FROM authorization_requests r JOIN oauth2_registered_client c ON c.client_id = r.client_id
                JOIN managed_applications a ON a.registered_id = c.id AND a.enabled
                WHERE r.id = ? AND r.browser_digest = ? AND r.expires_at > ?
                """).params(flow, binding(request.getSession()), clock.millis())
                .query((rs, row) -> new Responses.Application(rs.getString(1), rs.getString(2), "app", rs.getString(3)))
                .optional().orElse(null);
    }

    @Transactional
    public String resume(HttpSession session, String flow) {
        if (!valid(flow) || session.getAttribute(BROWSER) == null) throw ApiException.expired();
        String query = db.sql("""
                SELECT request_query FROM authorization_requests
                WHERE id = ? AND browser_digest = ? AND expires_at > ? FOR UPDATE
                """).params(flow, binding(session), clock.millis()).query(String.class)
                .optional().orElseThrow(ApiException::expired);
        db.sql("DELETE FROM authorization_requests WHERE id = ?").param(flow).update();
        return "/oauth2/authorize?" + query;
    }

    public static boolean valid(String flow) {
        return flow != null && flow.matches("[A-Za-z0-9_-]{43}");
    }

    private byte[] binding(HttpSession session) {
        return secrets.digest("browser", (String) session.getAttribute(BROWSER));
    }
}
