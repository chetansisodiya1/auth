package me.chetqn.auth.service;

import java.io.Serializable;
import java.time.Clock;
import java.time.Duration;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Requests;
import me.chetqn.auth.dto.Responses;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.security.ProviderRequests;
import me.chetqn.auth.security.ProviderRequests.LinkTarget;
import me.chetqn.auth.security.RateLimits;
import me.chetqn.auth.security.Secrets;
import me.chetqn.auth.service.AccountService.Member;
import me.chetqn.auth.service.SocialLoginService.Identity;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProviderLinkService {
    private static final String PENDING = "account.pendingProviderLink";
    private final AccountService accounts;
    private final SocialLoginService social;
    private final ProviderRequests requests;
    private final RateLimits limits;
    private final Secrets secrets;
    private final Clock clock;
    private final ActivityService activity;
    private final AuthProperties config;

    public ProviderLinkService(AccountService accounts, SocialLoginService social, ProviderRequests requests,
                               RateLimits limits, Secrets secrets, Clock clock, AuthProperties config, ActivityService activity) {
        this.accounts = accounts;
        this.social = social;
        this.requests = requests;
        this.limits = limits;
        this.secrets = secrets;
        this.clock = clock;
        this.activity = activity;
        this.config = config;
    }

    public List<Responses.Provider> providers(String userId) {
        var linked = social.linkedProviders(userId);
        return List.of("google", "github").stream().filter(requests::enabled)
                .map(id -> new Responses.Provider(id, linked.contains(id))).toList();
    }

    public Responses.ProviderRedirect start(Member member, String provider, HttpServletRequest request) {
        accounts.requireRecent(member.signedInAt());
        limits.check("link-provider", member.id(), 8, Duration.ofMinutes(10));
        if (!requests.enabled(provider)) throw new ApiException(400, "This provider is unavailable.");
        if (social.linkedProviders(member.id()).contains(provider)) throw alreadyLinked();
        request.getSession().removeAttribute(PENDING);
        return new Responses.ProviderRedirect(requests.startLink(request, member, provider));
    }

    // A successful OAuth callback stages a proof only. Final approval uses the original central login.
    public void review(LinkTarget target, OAuth2AuthenticationToken token, HttpSession session) {
        accounts.requireRecent(target.signedInAt());
        var identity = social.verifyLink(target.userId(), target.version(), token);
        long expires = Math.min(clock.millis() + config.challengeLifetime().toMillis(),
                target.signedInAt() + config.recentLogin().toMillis());
        session.setAttribute(PENDING, new Pending(target, identity, secrets.token(), expires));
    }

    public Responses.PendingLink pending(Member member, HttpSession session) {
        Pending pending = find(member, session);
        return pending == null ? null : new Responses.PendingLink(pending.identity().provider(), pending.token());
    }

    @Transactional
    public long finish(Member member, HttpSession session, Requests.LinkDecision decision) {
        Pending pending = find(member, session);
        if (pending == null || !pending.token().equals(decision.token())) throw ApiException.expired();
        session.removeAttribute(PENDING);
        if (!decision.confirm()) return member.version();

        accounts.requireRecent(member.signedInAt());
        var user = accounts.lock(member);
        social.checkLink(user, pending.identity());
        try {
            // Both unique constraints are authoritative even if another session links concurrently.
            social.insert(user.id(), pending.identity());
        }
        catch (DuplicateKeyException ex) {
            throw alreadyLinked();
        }
        activity.record("PROVIDER_LINKED", user.id(), null, null, pending.identity().provider());
        return accounts.revoke(user, member.sessionId());
    }

    private Pending find(Member member, HttpSession session) {
        if (!(session.getAttribute(PENDING) instanceof Pending pending)) return null;
        if (!pending.target().matches(member) || pending.expiresAt() <= clock.millis()
                || !requests.enabled(pending.identity().provider())) {
            session.removeAttribute(PENDING);
            return null;
        }
        return pending;
    }

    private static ApiException alreadyLinked() {
        return new ApiException(409, "This sign-in method is already linked.");
    }

    private record Pending(LinkTarget target, Identity identity, String token, long expiresAt) implements Serializable {}
}
