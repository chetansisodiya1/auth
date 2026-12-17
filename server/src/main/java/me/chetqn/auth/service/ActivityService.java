package me.chetqn.auth.service;

import java.time.Clock;

import me.chetqn.auth.entity.User;
import me.chetqn.auth.exception.ApiException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ActivityService {
    private final JdbcClient db;
    private final Clock clock;

    public ActivityService(JdbcClient db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    @Transactional
    public void signedIn(User user, String method) {
        int changed = db.sql("UPDATE users SET last_login_at = ? WHERE id = ? AND enabled AND security_version = ?")
                .params(clock.millis(), user.id(), user.securityVersion()).update();
        if (changed != 1) throw ApiException.unauthorized();
        record("SIGNED_IN", user.id(), null, null, method);
    }

    // A rejected login can roll back the caller. Preserve the failure without storing the attempted email.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void failed(String id, String method) {
        record("SIGN_IN_FAILED", id, null, null, method);
    }

    public void record(String event, String actor) {
        record(event, actor, null, null, null);
    }

    public void record(String event, String actor, String target, String clientId, String method) {
        db.sql("""
                INSERT INTO activity_events (occurred_at, event_type, actor_id, target_id, client_id, method)
                VALUES (?, ?, ?, ?, ?, ?)
                """).params(clock.millis(), event, actor, target, clientId, method).update();
    }
}
