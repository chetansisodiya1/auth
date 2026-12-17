package me.chetqn.auth.service;

import java.io.Serializable;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;

import jakarta.servlet.http.HttpSession;
import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Requests;
import me.chetqn.auth.entity.User;
import me.chetqn.auth.entity.User.Role;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.security.RateLimits;
import me.chetqn.auth.service.AccountService.Member;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminAccess {
    private static final String ELEVATION = "account.adminVerification";
    private final AccountService accounts;
    private final TwoFactorService factors;
    private final RateLimits limits;
    private final ActivityService activity;
    private final JdbcClient db;
    private final Clock clock;
    private final AuthProperties config;

    public AdminAccess(AccountService accounts, TwoFactorService factors, RateLimits limits,
                       ActivityService activity, JdbcClient db, Clock clock, AuthProperties config) {
        this.accounts = accounts;
        this.factors = factors;
        this.limits = limits;
        this.activity = activity;
        this.db = db;
        this.clock = clock;
        this.config = config;
    }

    public boolean nominated(String id) {
        return db.sql("""
                SELECT EXISTS(SELECT 1 FROM admin_setup WHERE user_id = ? AND expires_at > ?
                    AND NOT EXISTS (SELECT 1 FROM users WHERE account_role = 'ADMIN'))
                """)
                .params(id, clock.millis()).query(Boolean.class).single();
    }

    @Transactional
    public long claim(Member member, Requests.AdminClaim form) {
        accounts.requireRecent(member.signedInAt());
        limits.check("admin-setup", member.id(), 6, Duration.ofMinutes(10));
        var user = accounts.lock(member);
        var digest = db.sql("""
                SELECT proof_digest FROM admin_setup
                WHERE slot = 1 AND user_id = ? AND expires_at > ? FOR UPDATE
                """).params(user.id(), clock.millis()).query(byte[].class).optional().orElseThrow(AdminAccess::denied);
        if (!MessageDigest.isEqual(digest, sha256(form.key())) || user.role() != Role.USER
                || db.sql("SELECT EXISTS(SELECT 1 FROM users WHERE account_role = 'ADMIN')").query(Boolean.class).single()) {
            throw denied();
        }
        verify(user, form.code());
        user.changeRole(Role.ADMIN);
        db.sql("DELETE FROM admin_setup WHERE slot = 1").update();
        activity.record("ADMIN_ACTIVATED", user.id());
        return accounts.revoke(user, member.sessionId());
    }

    @Transactional
    public void unlock(Member member, String code) {
        var user = accounts.lock(member);
        if (user.role() != Role.ADMIN) throw denied();
        verify(user, code);
        activity.record("ADMIN_UNLOCKED", user.id());
    }

    public void elevate(HttpSession session, Member member) {
        session.setAttribute(ELEVATION, new Elevation(member.id(), member.version(), member.signedInAt(),
                clock.millis() + config.recentLogin().toMillis()));
    }

    public void lock(HttpSession session) {
        session.removeAttribute(ELEVATION);
    }

    public Long until(HttpSession session, Member member) {
        if (session.getAttribute(ELEVATION) instanceof Elevation proof && proof.userId().equals(member.id())
                && proof.version() == member.version() && proof.signedInAt() == member.signedInAt()
                && proof.expires() > clock.millis()) {
            return proof.expires();
        }
        return null;
    }

    // Invoked by the security chain on every /api/admin request, including reads.
    public boolean allowed(HttpSession session, Member member) {
        return until(session, member) != null && db.sql("""
                SELECT EXISTS(SELECT 1 FROM users u JOIN two_factor_credentials f ON f.user_id = u.id
                    WHERE u.id = ? AND u.security_version = ? AND u.enabled AND u.account_role = 'ADMIN')
                """).params(member.id(), member.version()).query(Boolean.class).single();
    }

    // Re-check the actor under a write lock in the same transaction as every privileged mutation.
    User authorize(Member member, String code) {
        User user = accounts.lock(member);
        if (user.role() != Role.ADMIN) throw denied();
        verify(user, code);
        return user;
    }

    private void verify(User user, String code) {
        limits.check("admin-proof", user.id(), 10, Duration.ofMinutes(5));
        if (!factors.enabled(user.id())) throw denied();
        try {
            factors.verify(user.id(), new Requests.Verification("authenticator", code));
        }
        catch (ApiException e) {
            activity.failed(user.id(), "admin");
            throw e;
        }
    }

    static ApiException denied() {
        return new ApiException(403, "Administrator verification is required.");
    }

    private static byte[] sha256(String key) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.US_ASCII));
        }
        catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private record Elevation(String userId, long version, long signedInAt, long expires) implements Serializable {}
}
