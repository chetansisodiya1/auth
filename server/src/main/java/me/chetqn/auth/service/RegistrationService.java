package me.chetqn.auth.service;

import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;

import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Requests;
import me.chetqn.auth.dto.Responses;
import me.chetqn.auth.entity.User;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.exception.InvalidProof;
import me.chetqn.auth.repository.UserRepository;
import me.chetqn.auth.security.RateLimits;
import me.chetqn.auth.security.Secrets;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RegistrationService {
    private final JdbcClient db;
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final EmailService mail;
    private final RateLimits limits;
    private final Secrets secrets;
    private final Clock clock;
    private final ActivityService activity;
    private final AuthProperties config;

    public RegistrationService(JdbcClient db, UserRepository users, PasswordEncoder passwords, EmailService mail,
                               RateLimits limits, Secrets secrets, Clock clock, AuthProperties config, ActivityService activity) {
        this.db = db;
        this.users = users;
        this.passwords = passwords;
        this.mail = mail;
        this.limits = limits;
        this.secrets = secrets;
        this.clock = clock;
        this.activity = activity;
        this.config = config;
    }

    @Transactional
    public String register(Requests.Register form) {
        limit(form.email());
        if (users.existsByEmail(form.email())) {
            throw new ApiException(400, "An account with this email already exists. Try signing in.");
        }
        String id = secrets.token();
        String code = secrets.emailCode();
        db.sql("""
                INSERT INTO email_verifications
                    (id, email, full_name, password_hash, code_digest, resend_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """).params(id, form.email(), form.name(), passwords.encode(form.password()),
                        secrets.digest(id, code), resendAt(), expiresAt()).update();
        mail.verify(form.email(), code);
        return id;
    }

    public Responses.Challenge status(String id) {
        return db.sql("""
                SELECT full_name, email, resend_at, expires_at FROM email_verifications
                WHERE id = ? AND expires_at > ? AND attempts < 6
                """).params(id, clock.millis())
                .query((rs, row) -> new Responses.Challenge("email", rs.getString(1), rs.getString(2),
                        rs.getLong(3), rs.getLong(4)))
                .optional().orElse(null);
    }

    @Transactional
    public void resend(String id) {
        Pending pending = lock(id);
        if (pending.resendAt() > clock.millis()) {
            throw new ApiException(429, "Wait before requesting another code.");
        }
        limit(pending.email());
        String code = secrets.emailCode();
        db.sql("""
                UPDATE email_verifications SET code_digest = ?, resend_at = ?, expires_at = ?, attempts = 0
                WHERE id = ?
                """).params(secrets.digest(id, code), resendAt(), expiresAt(), id).update();
        mail.verify(pending.email(), code);
    }

    @Transactional(noRollbackFor = InvalidProof.class)
    public User verify(String id, String code) {
        Pending pending = lock(id);
        if (!MessageDigest.isEqual(pending.digest(), secrets.digest(id, code))) {
            db.sql("UPDATE email_verifications SET attempts = attempts + 1 WHERE id = ?").param(id).update();
            throw new InvalidProof("Incorrect code. Check your email and try again.");
        }
        User user = users.saveAndFlush(new User(pending.email(), pending.name(), pending.hash(), clock.instant()));
        activity.record("REGISTERED", user.id(), null, null, "email");
        db.sql("DELETE FROM email_verifications WHERE email = ?").param(user.email()).update();
        return user;
    }

    private Pending lock(String id) {
        return db.sql("""
                SELECT email, full_name, password_hash, code_digest, resend_at FROM email_verifications
                WHERE id = ? AND expires_at > ? AND attempts < 6 FOR UPDATE
                """).params(id, clock.millis())
                .query((rs, row) -> new Pending(rs.getString(1), rs.getString(2), rs.getString(3),
                        rs.getBytes(4), rs.getLong(5))).optional().orElseThrow(ApiException::expired);
    }

    private void limit(String email) {
        limits.check("register", email, 6, Duration.ofMinutes(30));
    }

    private long resendAt() { return clock.millis() + config.resendDelay().toMillis(); }
    private long expiresAt() { return clock.millis() + config.emailLifetime().toMillis(); }

    private record Pending(String email, String name, String hash, byte[] digest, long resendAt) {}
}
