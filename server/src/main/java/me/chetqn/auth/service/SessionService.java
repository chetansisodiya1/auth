package me.chetqn.auth.service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Responses;
import me.chetqn.auth.entity.User;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.repository.UserRepository;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.FactorGrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.stereotype.Service;

@Service
public class SessionService {
    private static final String VERSION = "account.version";
    private static final String SIGNED_IN = "account.signedInAt";
    private static final String DEVICE = "account.device";
    private static final String EMAIL = "challenge.email";
    private static final String FACTOR = "challenge.factor";
    private static final String METHOD = "challenge.method";

    private final UserRepository users;
    private final RegistrationService registrations;
    private final LoginService logins;
    private final TwoFactorService factors;
    private final ProviderLinkService links;
    private final AdminAccess admin;
    private final ActivityService activity;
    private final AuthorizationService authorizations;
    private final HttpSessionSecurityContextRepository contexts;
    private final HttpSessionCsrfTokenRepository csrf;
    private final AuthProperties config;
    private final Clock clock;

    public SessionService(UserRepository users, RegistrationService registrations, LoginService logins,
                          TwoFactorService factors, ProviderLinkService links, AuthorizationService authorizations,
                          HttpSessionSecurityContextRepository contexts, HttpSessionCsrfTokenRepository csrf,
                          AuthProperties config, Clock clock, AdminAccess admin, ActivityService activity) {
        this.users = users;
        this.registrations = registrations;
        this.logins = logins;
        this.factors = factors;
        this.links = links;
        this.admin = admin;
        this.activity = activity;
        this.authorizations = authorizations;
        this.contexts = contexts;
        this.csrf = csrf;
        this.config = config;
        this.clock = clock;
    }

    public void checkSession(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null) return;
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null) return;
        if (!(authentication instanceof UsernamePasswordAuthenticationToken)
                || !(session.getAttribute(SIGNED_IN) instanceof Long at)
                || !(session.getAttribute(VERSION) instanceof Long version)
                || clock.millis() - at >= config.maxLifetime().toMillis()
                || !users.existsByIdAndSecurityVersionAndEnabledTrue(authentication.getName(), version)) {
            signOut(request);
        }
    }

    public void startRegistration(HttpSession session, String id) {
        session.removeAttribute(FACTOR);
        session.setAttribute(EMAIL, id);
    }

    public String emailChallenge(HttpSession session) {
        return required(session, EMAIL);
    }

    public String factorChallenge(HttpSession session) {
        return required(session, FACTOR);
    }

    private String required(HttpSession session, String key) {
        if (session.getAttribute(key) instanceof String id) return id;
        throw ApiException.expired();
    }

    public void begin(LoginService.Result result, String method, HttpServletRequest request, HttpServletResponse response) {
        if (result.user() != null) {
            signIn(result.user(), method, request, response);
            return;
        }
        var session = request.getSession();
        session.removeAttribute(EMAIL);
        session.setAttribute(FACTOR, result.challengeId());
        session.setAttribute(METHOD, method);
    }

    public void completeFactor(User user, HttpServletRequest request, HttpServletResponse response) {
        signIn(user, (String) request.getSession().getAttribute(METHOD), request, response);
    }

    public void signIn(User user, String method, HttpServletRequest request, HttpServletResponse response) {
        activity.signedIn(user, method);
        var session = request.getSession();
        request.changeSessionId();
        admin.lock(session);
        session.removeAttribute(METHOD);
        session.removeAttribute(EMAIL);
        session.removeAttribute(FACTOR);
        session.setAttribute(SIGNED_IN, clock.millis());
        session.setAttribute(VERSION, user.securityVersion());
        session.setAttribute(DEVICE, device(request.getHeader("User-Agent")));
        csrf.saveToken(null, request, response);
        var authentication = UsernamePasswordAuthenticationToken.authenticated(
                user.id(), null, List.of(new SimpleGrantedAuthority("ROLE_USER"),
                        FactorGrantedAuthority.fromFactor("CHETQN_LOGIN")));
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
    }

    public AccountService.Member member(HttpSession session) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof UsernamePasswordAuthenticationToken) || !auth.isAuthenticated()
                || !(session.getAttribute(VERSION) instanceof Long version)
                || !(session.getAttribute(SIGNED_IN) instanceof Long at)) {
            throw ApiException.unauthorized();
        }
        return new AccountService.Member(auth.getName(), version, session.getId(), at);
    }

    // The provider filter chain uses a request-only context. Check the original login in the session.
    public static boolean matchesLogin(HttpSession session, String userId, long version, long signedInAt) {
        return session.getAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY)
                instanceof SecurityContext context
                && context.getAuthentication() instanceof UsernamePasswordAuthenticationToken auth
                && auth.isAuthenticated() && userId.equals(auth.getName())
                && Long.valueOf(version).equals(session.getAttribute(VERSION))
                && Long.valueOf(signedInAt).equals(session.getAttribute(SIGNED_IN));
    }

    public void keepCurrent(HttpServletRequest request, HttpServletResponse response, long version) {
        admin.lock(request.getSession());
        request.getSession().setAttribute(VERSION, version);
        request.changeSessionId();
        csrf.saveToken(null, request, response);
    }

    public void signOut(HttpServletRequest request) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof UsernamePasswordAuthenticationToken) activity.record("SIGNED_OUT", auth.getName());
        SecurityContextHolder.clearContext();
        var session = request.getSession(false);
        if (session != null) session.invalidate();
    }

    public Responses.Session snapshot(HttpServletRequest request, HttpServletResponse response) {
        var session = request.getSession();
        String token = csrf.loadDeferredToken(request, response).get().getToken();
        var application = authorizations.app(request);
        Responses.Account account = null;
        Responses.Challenge challenge = null;
        if (session.getAttribute(SIGNED_IN) != null) {
            var current = member(session);
            User user = users.findById(current.id())
                    .filter(u -> u.enabled() && u.securityVersion() == current.version())
                    .orElseThrow(ApiException::unauthorized);
            var signIn = new Responses.SignIn((String) session.getAttribute(DEVICE), Instant.ofEpochMilli(current.signedInAt()));
            account = new Responses.Account(user.name(), user.email(), user.avatar(), user.passwordChangedAt(),
                    factors.enabled(user.id()), factors.remaining(user.id()), signIn,
                    links.providers(user.id()), links.pending(current, session), user.id(), user.role(),
                    user.role() == User.Role.USER && admin.nominated(user.id()), admin.until(session, current));
        }
        else if (session.getAttribute(EMAIL) instanceof String id) {
            challenge = registrations.status(id);
            if (challenge == null) session.removeAttribute(EMAIL);
        }
        else if (session.getAttribute(FACTOR) instanceof String id) {
            if (logins.pending(id)) challenge = new Responses.Challenge("two-factor", null, null, null, null);
            else session.removeAttribute(FACTOR);
        }
        return new Responses.Session(token, account, challenge, application, account != null && application != null);
    }

    public boolean adminAllowed(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session == null) return false;
        try {
            return admin.allowed(session, member(session));
        } catch (ApiException ex) {
            return false;
        }
    }

    private static String device(String agent) {
        if (agent == null) return "Browser";
        String browser = agent.contains("Edg/") ? "Edge"
                : agent.contains("Firefox") || agent.contains("FxiOS") ? "Firefox"
                : agent.contains("Chrome") || agent.contains("CriOS") ? "Chrome"
                : agent.contains("Safari") ? "Safari" : "Browser";
        String os = agent.contains("iPhone") ? "iPhone" : agent.contains("iPad") ? "iPad"
                : agent.contains("Android") ? "Android" : agent.contains("Mac OS") ? "macOS"
                : agent.contains("Windows") ? "Windows" : agent.contains("Linux") ? "Linux" : null;
        return os == null ? browser : browser + " on " + os;
    }
}
