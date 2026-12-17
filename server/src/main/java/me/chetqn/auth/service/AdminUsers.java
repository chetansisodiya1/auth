package me.chetqn.auth.service;

import java.time.Clock;

import me.chetqn.auth.dto.Admin.UserAction;
import me.chetqn.auth.dto.Admin.UserChange;
import me.chetqn.auth.entity.User;
import me.chetqn.auth.entity.User.Role;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.repository.UserRepository;
import me.chetqn.auth.service.AccountService.Member;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminUsers {
    private final AdminAccess access;
    private final AccountService accounts;
    private final UserRepository users;
    private final TwoFactorService factors;
    private final ActivityService activity;
    private final JdbcClient db;
    private final Clock clock;

    public AdminUsers(AdminAccess access, AccountService accounts, UserRepository users, TwoFactorService factors,
                      ActivityService activity, JdbcClient db, Clock clock) {
        this.access = access;
        this.accounts = accounts;
        this.users = users;
        this.factors = factors;
        this.activity = activity;
        this.db = db;
        this.clock = clock;
    }

    @Transactional
    public void change(Member member, String id, UserChange change) {
        // The acting admin stays enabled and cannot remove their own last access.
        if (member.id().equals(id)) throw new ApiException(403, "Manage your own account from Security.");
        User actor = access.authorize(member, change.code());
        User target = users.lockById(id).orElseThrow(() -> new ApiException(404, "Account not found."));
        switch (change.action()) {
            case BLOCK, UNBLOCK -> {
                if (target.role() != Role.USER) throw new ApiException(409, "Remove administrator access first.");
                boolean enabled = change.action() == UserAction.UNBLOCK;
                if (target.enabled() == enabled) throw changed();
                target.setEnabled(enabled);
                db.sql("DELETE FROM password_reset_tokens WHERE user_id = ?").param(id).update();
            }
            case SIGN_OUT -> { /* Revoked below. */ }
            case PROMOTE -> {
                if (target.role() != Role.USER) throw changed();
                if (!target.enabled() || !factors.enabled(target.id())) {
                    throw new ApiException(409, "An active account with an authenticator is required.");
                }
                target.changeRole(Role.ADMIN);
            }
            case DEMOTE -> {
                if (target.role() != Role.ADMIN) throw changed();
                target.changeRole(Role.USER);
            }
        }
        revoke(target);
        String event = switch (change.action()) {
            case BLOCK -> "USER_BLOCKED";
            case UNBLOCK -> "USER_UNBLOCKED";
            case SIGN_OUT -> "SESSIONS_REVOKED";
            case PROMOTE -> "ADMIN_GRANTED";
            case DEMOTE -> "ADMIN_REMOVED";
        };
        activity.record(event, actor.id(), target.id(), null, null);
    }

    private void revoke(User user) {
        accounts.revoke(user, null);
        db.sql("DELETE FROM oauth2_authorization WHERE principal_name = ?").param(user.id()).update();
    }

    @Transactional
    public void revokeSession(Member member, String reference, String code) {
        User actor = access.authorize(member, code);
        var target = db.sql("""
                SELECT PRINCIPAL_NAME FROM SPRING_SESSION
                WHERE PRIMARY_ID = ? AND SESSION_ID <> ? AND EXPIRY_TIME > ? AND PRINCIPAL_NAME IS NOT NULL
                """).params(reference, member.sessionId(), clock.millis()).query(String.class)
                .optional().orElseThrow(AdminUsers::changed);
        var user = users.lockById(target).orElseThrow(AdminUsers::changed);
        int changed = db.sql("""
                DELETE FROM SPRING_SESSION WHERE PRIMARY_ID = ? AND PRINCIPAL_NAME = ? AND SESSION_ID <> ?
                """).params(reference, target, member.sessionId()).update();
        if (changed != 1) throw changed();
        activity.record("SESSION_REVOKED", actor.id(), target, null, null);
    }

    private static ApiException changed() {
        return new ApiException(409, "This account or session changed. Refresh and try again.");
    }
}
