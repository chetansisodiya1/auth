package me.chetqn.auth.security;

import java.io.Serializable;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.service.AccountService.Member;
import me.chetqn.auth.service.AuthorizationService;
import me.chetqn.auth.service.SessionService;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.AuthorizationRequestRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.endpoint.OAuth2ParameterNames;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.stereotype.Component;

// Spring Session stores separate, bounded provider states. The app handle is kept
// alongside its state so simultaneous browser tabs cannot swap callbacks.
@Component
public final class ProviderRequests implements AuthorizationRequestRepository<OAuth2AuthorizationRequest> {
    private static final String PREFIX = "provider.state.";
    private static final String FLOW = "provider.flow";
    private static final String LINK = "provider.link";
    private static final String EXPIRED_LINK = "provider.linkExpired";
    private final AuthProperties config;
    private final Clock clock;
    private final ClientRegistrationRepository providers;
    private final DefaultOAuth2AuthorizationRequestResolver linkRequests;

    public ProviderRequests(AuthProperties config, Clock clock, ClientRegistrationRepository providers) {
        this.config = config;
        this.clock = clock;
        this.providers = providers;
        linkRequests = new DefaultOAuth2AuthorizationRequestResolver(providers, "/oauth2/authorization");
        linkRequests.setAuthorizationRequestCustomizer(builder ->
                builder.additionalParameters(params -> params.put("prompt", "select_account")));
    }

    public boolean enabled(String provider) {
        return providers.findByRegistrationId(provider) != null;
    }

    // Only the authenticated, CSRF-protected account endpoint can attach a link target.
    public String startLink(HttpServletRequest request, Member member, String provider) {
        var authorization = linkRequests.resolve(request, provider);
        var target = new LinkTarget(member.id(), member.version(), member.signedInAt());
        store(authorization, request, null, target);
        return authorization.getAuthorizationRequestUri();
    }

    @Override
    public void saveAuthorizationRequest(OAuth2AuthorizationRequest authorization, HttpServletRequest request,
                                         HttpServletResponse response) {
        if (authorization == null) {
            removeAuthorizationRequest(request, response);
            return;
        }
        String flow = request.getParameter("flow");
        store(authorization, request, AuthorizationService.valid(flow) ? flow : null, null);
    }

    private void store(OAuth2AuthorizationRequest authorization, HttpServletRequest request,
                       String flow, LinkTarget link) {
        var session = request.getSession();
        var pending = new ArrayList<String>();
        for (String key : Collections.list(session.getAttributeNames())) {
            if (!key.startsWith(PREFIX)) continue;
            var entry = (Entry) session.getAttribute(key);
            // A new linking attempt replaces earlier attempts, without affecting app sign-ins.
            if (entry.expires() <= clock.millis() || (link != null && entry.link() != null)) session.removeAttribute(key);
            else pending.add(key);
        }
        if (pending.size() >= 8) {
            pending.stream().min(Comparator.comparingLong(key -> ((Entry) session.getAttribute(key)).expires()))
                    .ifPresent(session::removeAttribute);
        }
        session.setAttribute(PREFIX + authorization.getState(), new Entry(authorization, flow,
                clock.millis() + config.challengeLifetime().toMillis(), link));
    }

    @Override
    public OAuth2AuthorizationRequest loadAuthorizationRequest(HttpServletRequest request) {
        var session = request.getSession(false);
        String state = request.getParameter("state");
        if (session == null || state == null || state.length() > 256 || request.getParameterValues("state").length != 1
                || !(session.getAttribute(PREFIX + state) instanceof Entry entry)
                || !entry.request().getState().equals(state)) return null;
        String provider = entry.request().getAttribute(OAuth2ParameterNames.REGISTRATION_ID);
        if (!request.getServletPath().equals("/login/oauth2/code/" + provider)) return null;
        LinkTarget target = entry.link();
        if (target != null) {
            if (entry.expires() <= clock.millis()
                    || clock.millis() - target.signedInAt() > config.recentLogin().toMillis()
                    || !SessionService.matchesLogin(session, target.userId(), target.version(), target.signedInAt())) {
                session.removeAttribute(PREFIX + state);
                request.setAttribute(EXPIRED_LINK, true);
                return null;
            }
            request.setAttribute(LINK, target);
        }
        else if (entry.expires() <= clock.millis()
                || session.getAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY) != null) {
            // A login begun as a guest must never switch an already authenticated account.
            return null;
        }
        request.setAttribute(FLOW, entry.flow());
        return entry.request();
    }

    @Override
    public OAuth2AuthorizationRequest removeAuthorizationRequest(HttpServletRequest request, HttpServletResponse response) {
        var authorization = loadAuthorizationRequest(request);
        if (authorization != null) request.getSession().removeAttribute(PREFIX + authorization.getState());
        return authorization;
    }

    public static String destination(HttpServletRequest request, String path) {
        String flow = (String) request.getAttribute(FLOW);
        return AuthorizationService.valid(flow) ? path + (path.contains("?") ? "&" : "?") + "flow=" + flow : path;
    }

    public static LinkTarget linkTarget(HttpServletRequest request) {
        return (LinkTarget) request.getAttribute(LINK);
    }

    public static boolean expiredLink(HttpServletRequest request) {
        return Boolean.TRUE.equals(request.getAttribute(EXPIRED_LINK));
    }

    public record LinkTarget(String userId, long version, long signedInAt) implements Serializable {
        public boolean matches(Member member) {
            return userId.equals(member.id()) && version == member.version() && signedInAt == member.signedInAt();
        }
    }

    private record Entry(OAuth2AuthorizationRequest request, String flow, long expires, LinkTarget link)
            implements Serializable {}
}
