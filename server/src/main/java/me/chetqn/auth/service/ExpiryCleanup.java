package me.chetqn.auth.service;

import java.time.Clock;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ExpiryCleanup {
    private final JdbcClient db;
    private final Clock clock;

    public ExpiryCleanup(JdbcClient db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "PT10M", initialDelayString = "PT1M")
    public void removeExpiredRecords() {
        long now = clock.millis();
        db.sql("DELETE FROM admin_setup WHERE expires_at <= ?").param(now).update();
        db.sql("DELETE FROM activity_events WHERE occurred_at < ? LIMIT 10000")
                .param(now - java.time.Duration.ofDays(90).toMillis()).update();
        db.sql("DELETE FROM email_verifications WHERE expires_at <= ?").param(now).update();
        db.sql("DELETE FROM login_challenges WHERE expires_at <= ?").param(now).update();
        db.sql("DELETE FROM password_reset_tokens WHERE expires_at <= ?").param(now).update();
        db.sql("DELETE FROM authorization_requests WHERE expires_at <= ?").param(now).update();
        db.sql("""
                DELETE FROM oauth2_authorization WHERE authorization_code_expires_at < CURRENT_TIMESTAMP
                AND (access_token_expires_at IS NULL OR access_token_expires_at < CURRENT_TIMESTAMP)
                AND (oidc_id_token_expires_at IS NULL OR oidc_id_token_expires_at < CURRENT_TIMESTAMP)
                """).update();
    }
}
