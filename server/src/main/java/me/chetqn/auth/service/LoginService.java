package me.chetqn.auth.service;

import java.time.Clock;
import java.time.Duration;

import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Requests;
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
public class LoginService {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final TwoFactorService factors;
    private final JdbcClient db;
    private final RateLimits limits;
    private final Secrets secrets;
    private final Clock clock;
    private final ActivityService activity;
    private final AuthProperties config;
    private final String dummyHash;

    public LoginService(UserRepository users, PasswordEncoder passwords, TwoFactorService factors, JdbcClient db,
                        RateLimits limits, Secrets secrets, Clock clock, AuthProperties config, ActivityService activity) {
        this.users = users;
        this.passwords = passwords;
        this.factors = factors;
        this.db = db;
        this.limits = limits;
        this.secrets = secrets;
        this.clock = clock;
        this.activity = activity;
        this.config = config;
        this.dummyHash = passwords.encode(secrets.token());
    }

    @Transactional
    public Result login(Requests.Login input) {
        limits.check("password", input.email(), 10, Duration.ofMinutes(10));
        User user = users.findByEmail(input.email()).orElse(null);
        String hash = user == null ? null : user.passwordHash();
        boolean matches = passwords.matches(input.password(), hash == null ? dummyHash : hash);
        if (!matches || hash == null || !user.enabled()) {
            activity.failed(user == null ? null : user.id(), "email");
            throw new ApiException(400, "Incorrect email or password.");
        }
        return begin(user);
    }

    @Transactional
    public Result begin(User user) {
        if (!user.enabled()) throw ApiException.unauthorized();
        if (!factors.enabled(user.id())) return new Result(user, null);
        String id = secrets.token();
        db.sql("""
                INSERT INTO login_challenges (id, user_id, security_version, expires_at)
                VALUES (?, ?, ?, ?)
                """).params(id, user.id(), user.securityVersion(), clock.millis() + config.challengeLifetime().toMillis())
                .update();
        return new Result(null, id);
    }

    public boolean pending(String id) {
        return db.sql("""
                SELECT EXISTS(SELECT 1 FROM login_challenges c JOIN users u ON c.user_id = u.id
                    WHERE c.id = ? AND c.expires_at > ? AND c.attempts < 6
                    AND c.security_version = u.security_version AND u.enabled)
                """).params(id, clock.millis()).query(Boolean.class).single();
    }

    @Transactional(noRollbackFor = InvalidProof.class)
    public User verify(String id, Requests.Verification input) {
        String userId = db.sql("SELECT user_id FROM login_challenges WHERE id = ?").param(id)
                .query(String.class).optional().orElseThrow(ApiException::expired);
        User user = users.lockById(userId).filter(User::enabled).orElseThrow(ApiException::expired);
        int updated = db.sql("""
                UPDATE login_challenges SET attempts = attempts + 1 WHERE id = ? AND user_id = ?
                    AND security_version = ? AND expires_at > ? AND attempts < 6
                """).params(id, userId, user.securityVersion(), clock.millis()).update();
        if (updated != 1) throw ApiException.expired();
        limits.check("two-factor", userId, 10, Duration.ofMinutes(10));
        try {
            factors.verify(userId, input);
        } catch (InvalidProof ex) {
            activity.failed(userId, "two-factor");
            throw ex;
        }
        db.sql("DELETE FROM login_challenges WHERE id = ?").param(id).update();
        return user;
    }

    public record Result(User user, String challengeId) {}
}
