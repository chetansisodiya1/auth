package me.chetqn.auth.service;

import java.time.Clock;
import java.time.Duration;
import java.util.List;

import jakarta.servlet.http.HttpSession;
import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Requests;
import me.chetqn.auth.dto.Responses;
import me.chetqn.auth.entity.User;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.repository.UserRepository;
import me.chetqn.auth.security.RateLimits;
import me.chetqn.auth.security.Secrets;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {
    private final UserRepository users;
    private final AvatarService avatars;
    private final PasswordEncoder passwords;
    private final TwoFactorService factors;
    private final JdbcClient db;
    private final RateLimits limits;
    private final EmailService mail;
    private final Secrets secrets;
    private final Clock clock;
    private final ActivityService activity;
    private final AuthProperties config;

    public AccountService(UserRepository users, AvatarService avatars, PasswordEncoder passwords,
                          TwoFactorService factors, JdbcClient db, RateLimits limits,
                          EmailService mail, Secrets secrets, Clock clock, AuthProperties config, ActivityService activity) {
        this.users = users;
        this.avatars = avatars;
        this.passwords = passwords;
        this.factors = factors;
        this.db = db;
        this.limits = limits;
        this.mail = mail;
        this.secrets = secrets;
        this.clock = clock;
        this.activity = activity;
        this.config = config;
    }

    @Transactional
    public void forgot(String email) {
        limits.check("forgot", email, 4, Duration.ofMinutes(15));
        users.findByEmail(email).filter(User::enabled).ifPresent(user -> {
            String token = secrets.token();
            db.sql("""
                    INSERT INTO password_reset_tokens (user_id, token_digest, expires_at)
                    VALUES (?, ?, ?) AS incoming ON DUPLICATE KEY UPDATE
                    token_digest = incoming.token_digest, expires_at = incoming.expires_at
                    """).params(user.id(), secrets.digest("reset", token),
                    clock.millis() + config.resetLifetime().toMillis()).update();
            mail.reset(email, token);
        });
    }

    @Transactional
    public void reset(Requests.Reset form) {
        byte[] digest = secrets.digest("reset", form.token());
        String id = db.sql("SELECT user_id FROM password_reset_tokens WHERE token_digest = ? AND expires_at > ?")
                .params(digest, clock.millis()).query(String.class).optional().orElseThrow(this::invalidReset);
        User user = users.lockById(id).filter(User::enabled).orElseThrow(this::invalidReset);
        int consumed = db.sql("DELETE FROM password_reset_tokens WHERE user_id = ? AND token_digest = ? AND expires_at > ?")
                .params(id, digest, clock.millis()).update();
        if (consumed != 1) throw invalidReset();
        user.setPassword(passwords.encode(form.password()), clock.instant());
        activity.record("PASSWORD_RESET", user.id());
        revoke(user, null);
    }

    private ApiException invalidReset() {
        return new ApiException(400, "This reset link is invalid or has expired.");
    }

    @Transactional
    public void profile(Member member, Requests.Profile form) {
        String avatar = avatars.validate(form.avatar());
        lock(member).editProfile(form.name(), avatar);
    }

    @Transactional
    public long password(Member member, Requests.Password input) {
        limits.check("change-password", member.id(), 6, Duration.ofMinutes(10));
        User user = lock(member);
        if (user.passwordHash() == null) {
            requireRecent(member.signedInAt());
            if (!input.currentPassword().isEmpty()) throw new ApiException(400, "Leave the current password empty.");
        }
        else {
            if (!passwords.matches(input.currentPassword(), user.passwordHash())) {
                throw new ApiException(400, "Your current password is incorrect.");
            }
            if (input.currentPassword().equals(input.password())) {
                throw new ApiException(400, "Choose a different password.");
            }
        }
        user.setPassword(passwords.encode(input.password()), clock.instant());
        activity.record("PASSWORD_CHANGED", user.id());
        db.sql("DELETE FROM password_reset_tokens WHERE user_id = ?").param(user.id()).update();
        return revoke(user, member.sessionId());
    }

    @Transactional
    public Responses.Setup setup(Member member, HttpSession session) {
        requireRecent(member.signedInAt());
        User user = lock(member);
        return factors.setup(session, user.id(), user.email());
    }

    @Transactional
    public Change enable(Member member, HttpSession session, String code) {
        requireRecent(member.signedInAt());
        limitProof(member);
        User user = lock(member);
        var codes = factors.enable(session, user.id(), code);
        activity.record("MFA_ENABLED", user.id());
        return new Change(revoke(user, member.sessionId()), codes);
    }

    @Transactional
    public long disable(Member member, Requests.Verification proof) {
        limitProof(member);
        User user = lock(member);
        if (user.role() != User.Role.USER) {
            throw new ApiException(403, "Two-step verification is required for administrators.");
        }
        factors.verify(user.id(), proof);
        factors.disable(user.id());
        activity.record("MFA_DISABLED", user.id());
        return revoke(user, member.sessionId());
    }

    @Transactional
    public List<String> codes(Member member, Requests.Verification proof) {
        limitProof(member);
        User user = lock(member);
        factors.verify(user.id(), proof);
        activity.record("RECOVERY_REGENERATED", user.id());
        return factors.regenerate(user.id());
    }

    @Transactional
    public void logoutAll(Member member) {
        revoke(lock(member), member.sessionId());
        activity.record("SIGNED_OUT_ALL", member.id());
    }

    private void limitProof(Member member) {
        limits.check("factor-settings", member.id(), 8, Duration.ofMinutes(10));
    }

    User lock(Member member) {
        return users.lockById(member.id())
                .filter(user -> user.enabled() && user.securityVersion() == member.version())
                .orElseThrow(ApiException::unauthorized);
    }

    void requireRecent(long signedInAt) {
        if (clock.millis() - signedInAt > config.recentLogin().toMillis()) {
            throw new ApiException(403, "Sign out and sign back in before changing this security setting.");
        }
    }

    // Incrementing the version also covers challenges and concurrent requests not yet flushed to Spring Session.
    long revoke(User user, String keep) {
        user.revokeSessions();
        db.sql("DELETE FROM login_challenges WHERE user_id = ?").param(user.id()).update();
        db.sql("DELETE FROM SPRING_SESSION WHERE PRINCIPAL_NAME = ? AND SESSION_ID <> ?")
                .params(user.id(), keep == null ? "" : keep).update();
        return user.securityVersion();
    }

    public record Member(String id, long version, String sessionId, long signedInAt) {}
    public record Change(long version, List<String> codes) {}
}
