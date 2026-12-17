package me.chetqn.auth.service;

import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Admin;
import me.chetqn.auth.dto.Admin.AppAction;
import me.chetqn.auth.dto.Admin.AppForm;
import me.chetqn.auth.dto.Admin.AppResult;
import me.chetqn.auth.dto.Admin.Application;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.security.Secrets;
import me.chetqn.auth.service.AccountService.Member;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ApplicationService {
    private static final Set<String> SCOPES = Set.of("openid", "profile", "email");
    private static final String SELECT = """
            SELECT c.client_id, c.client_name, a.website, c.redirect_uris, a.logo, c.scopes, a.enabled,
                   a.created_at, a.updated_at, a.revision
            FROM managed_applications a JOIN oauth2_registered_client c ON c.id = a.registered_id
            """;
    private final AdminAccess access;
    private final ClientRegistry clients;
    private final AvatarService images;
    private final ActivityService activity;
    private final PasswordEncoder passwords;
    private final Secrets secrets;
    private final JdbcClient db;
    private final Clock clock;
    private final AuthProperties config;

    public ApplicationService(AdminAccess access, ClientRegistry clients, AvatarService images, ActivityService activity,
                              PasswordEncoder passwords, Secrets secrets, JdbcClient db, Clock clock, AuthProperties config) {
        this.access = access;
        this.clients = clients;
        this.images = images;
        this.activity = activity;
        this.passwords = passwords;
        this.secrets = secrets;
        this.db = db;
        this.clock = clock;
        this.config = config;
    }

    public Admin.Page<Application> list(int page) {
        long total = db.sql("SELECT COUNT(*) FROM managed_applications").query(Long.class).single();
        var rows = db.sql(SELECT + " ORDER BY a.created_at DESC, a.registered_id LIMIT 12 OFFSET ?")
                .param((page - 1L) * 12).query(ApplicationService::app).list();
        return new Admin.Page<>(rows, total, page, 12);
    }

    public Application get(String id) {
        return db.sql(SELECT + " WHERE c.client_id = ?").param(id).query(ApplicationService::app)
                .optional().orElseThrow(ApplicationService::missing);
    }

    private static Application app(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new Application(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                Set.of(rs.getString(6).split(",")), rs.getBoolean(7), rs.getLong(8), rs.getLong(9), rs.getLong(10));
    }

    @Transactional
    public AppResult create(Member member, AppForm form) {
        String logo = validate(form);
        access.authorize(member, form.code());
        String key = UUID.randomUUID().toString();
        String id = "ca_" + UUID.randomUUID().toString().replace("-", "");
        String secret = secrets.token();
        long now = clock.millis();
        clients.save(clients.build(key, id, form.name().strip(), form.callback(), form.scopes(),
                passwords.encode(secret), Instant.ofEpochMilli(now)));
        db.sql("""
                INSERT INTO managed_applications (registered_id, website, logo, registered_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """).params(key, form.website(), logo, member.id(), now, now).update();
        activity.record("APP_REGISTERED", member.id(), null, id, null);
        return new AppResult(get(id), secret);
    }

    @Transactional
    public AppResult edit(Member member, String id, AppForm form) {
        String logo = validate(form);
        access.authorize(member, form.code());
        var existing = lock(id, form.revision());
        var before = get(id);
        if (!before.callback().equals(form.callback()) || !before.scopes().equals(form.scopes())) {
            revoke(existing.key(), id);
        }
        clients.save(clients.build(existing.key(), id, form.name().strip(), form.callback(), form.scopes(),
                existing.hash(), Instant.ofEpochMilli(before.createdAt())));
        db.sql("""
                UPDATE managed_applications SET website = ?, logo = ?, revision = revision + 1, updated_at = ?
                WHERE registered_id = ?
                """).params(form.website(), logo, clock.millis(), existing.key()).update();
        activity.record("APP_UPDATED", member.id(), null, id, null);
        return new AppResult(get(id), null);
    }

    @Transactional
    public AppResult change(Member member, String id, Admin.AppChange change) {
        access.authorize(member, change.code());
        var existing = lock(id, change.revision());
        String secret = null;
        boolean enabled = existing.enabled();
        if (change.action() == AppAction.ROTATE) {
            secret = secrets.token();
            db.sql("UPDATE oauth2_registered_client SET client_secret = ? WHERE id = ?")
                    .params(passwords.encode(secret), existing.key()).update();
        } else {
            enabled = change.action() == AppAction.ENABLE;
            if (enabled == existing.enabled()) throw changed();
        }
        revoke(existing.key(), id);
        db.sql("""
                UPDATE managed_applications SET enabled = ?, updated_at = ?, revision = revision + 1
                WHERE registered_id = ?
                """).params(enabled, clock.millis(), existing.key()).update();
        String event = switch (change.action()) {
            case ENABLE -> "APP_ENABLED";
            case DISABLE -> "APP_DISABLED";
            case ROTATE -> "APP_SECRET_ROTATED";
        };
        activity.record(event, member.id(), null, id, null);
        return new AppResult(get(id), secret);
    }

    private void revoke(String key, String id) {
        db.sql("DELETE FROM authorization_requests WHERE client_id = ?").param(id).update();
        db.sql("DELETE FROM oauth2_authorization WHERE registered_client_id = ?").param(key).update();
        db.sql("DELETE FROM oauth2_authorization_consent WHERE registered_client_id = ?").param(key).update();
    }

    private Stored lock(String id, Long expected) {
        Stored app = db.sql("""
                SELECT c.id, c.client_secret, a.enabled, a.revision
                FROM managed_applications a JOIN oauth2_registered_client c ON c.id = a.registered_id
                WHERE c.client_id = ? FOR UPDATE
                """).param(id).query((rs, row) -> new Stored(rs.getString(1), rs.getString(2),
                rs.getBoolean(3), rs.getLong(4))).optional().orElseThrow(ApplicationService::missing);
        if (expected == null || expected != app.revision()) throw changed();
        return app;
    }

    private String validate(AppForm form) {
        if (form.name().isBlank() || form.name().matches("(?s).*[\\p{Cc}\\p{Cf}].*")) {
            throw new ApiException(400, "Enter a plain-text application name.");
        }
        boolean local = "http".equals(config.origin().getScheme());
        if (!validUrl(form.website(), local) || !validUrl(form.callback(), local)) {
            throw new ApiException(400, "Use exact HTTPS URLs without wildcards, credentials or fragments. HTTP is local only.");
        }
        if (!form.scopes().contains("openid") || !SCOPES.containsAll(form.scopes())) {
            throw new ApiException(400, "Include openid and only the optional profile and email scopes.");
        }
        try {
            return images.validate(form.logo());
        } catch (ApiException ex) {
            throw new ApiException(400, "Choose a valid, square application logo.");
        }
    }

    public static boolean validUrl(String input, boolean local) {
        try {
            URI uri = URI.create(input);
            return AuthProperties.validUrl(uri) && (local || "https".equals(uri.getScheme()))
                    && uri.getPort() != 0 && uri.getPort() <= 65535
                    && uri.toASCIIString().equals(input) && !input.contains(",") && !input.contains("*")
                    && !input.matches("(?i).*(%0a|%0d|%00).*");
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    private static ApiException missing() {
        return new ApiException(404, "Application not found.");
    }

    private static ApiException changed() {
        return new ApiException(409, "This application changed. Reload it before trying again.");
    }

    private record Stored(String key, String hash, boolean enabled, long revision) {}
}
