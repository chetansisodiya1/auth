package me.chetqn.auth.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import me.chetqn.auth.config.AuthProperties;
import me.chetqn.auth.dto.Admin;
import me.chetqn.auth.dto.Admin.Event;
import me.chetqn.auth.dto.Admin.LoginSession;
import me.chetqn.auth.dto.Admin.Page;
import me.chetqn.auth.dto.Admin.Person;
import me.chetqn.auth.entity.User.Role;
import me.chetqn.auth.exception.ApiException;
import me.chetqn.auth.service.AccountService.Member;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.stereotype.Service;

@Service
public class AdminDirectory {
    private static final int SIZE = 20;
    private static final String PEOPLE = """
            SELECT u.id, u.full_name, u.email, u.account_role, u.enabled, u.created_at, u.last_login_at,
                   EXISTS(SELECT 1 FROM two_factor_credentials WHERE user_id = u.id),
                   (SELECT COUNT(*) FROM SPRING_SESSION s WHERE s.PRINCIPAL_NAME = u.id AND s.EXPIRY_TIME > ?),
                   u.password_hash IS NOT NULL,
                   EXISTS(SELECT 1 FROM social_accounts WHERE user_id = u.id AND provider = 'google'),
                   EXISTS(SELECT 1 FROM social_accounts WHERE user_id = u.id AND provider = 'github')
            FROM users u
            """;
    private static final String EVENTS = """
            SELECT e.id, e.occurred_at, e.event_type, actor.email, target.email, e.client_id, e.method
            FROM activity_events e LEFT JOIN users actor ON actor.id = e.actor_id
            LEFT JOIN users target ON target.id = e.target_id
            """;
    private final JdbcClient db;
    private final SessionRepository<? extends Session> sessions;
    private final AuthProperties config;
    private final Environment environment;
    private final Clock clock;

    public AdminDirectory(JdbcClient db, SessionRepository<? extends Session> sessions, AuthProperties config,
                          Environment environment, Clock clock) {
        this.db = db;
        this.sessions = sessions;
        this.config = config;
        this.environment = environment;
        this.clock = clock;
    }

    public Admin.Overview overview() {
        LocalDate today = clock.instant().atZone(ZoneOffset.UTC).toLocalDate();
        var counts = db.sql("""
                SELECT (SELECT COUNT(*) FROM users),
                       (SELECT COUNT(*) FROM users WHERE created_at >= ?),
                       (SELECT COUNT(*) FROM SPRING_SESSION s JOIN users u ON u.id = s.PRINCIPAL_NAME
                         WHERE s.EXPIRY_TIME > ? AND u.enabled),
                       (SELECT COUNT(*) FROM managed_applications WHERE enabled),
                       (SELECT COUNT(*) FROM users WHERE NOT enabled),
                       (SELECT COUNT(*) FROM social_accounts WHERE provider = 'google'),
                       (SELECT COUNT(*) FROM social_accounts WHERE provider = 'github'),
                       (SELECT COUNT(*) FROM two_factor_credentials)
                """).params(today.atStartOfDay(), clock.millis()).query((rs, row) -> new Admin.Counts(
                rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getLong(6),
                rs.getLong(7), rs.getLong(8))).single();
        Map<String, Admin.Day> days = db.sql("""
                SELECT DATE(created_at), COUNT(*) FROM users WHERE created_at >= ? GROUP BY DATE(created_at)
                """).param(today.minusDays(13).atStartOfDay()).query((rs, row) ->
                new Admin.Day(rs.getString(1), rs.getLong(2))).list().stream()
                .collect(Collectors.toMap(Admin.Day::date, Function.identity()));
        List<Admin.Day> growth = today.minusDays(13).datesUntil(today.plusDays(1))
                .map(day -> days.getOrDefault(day.toString(), new Admin.Day(day.toString(), 0))).toList();
        boolean local = List.of("localhost", "127.0.0.1", "::1")
                .contains(environment.getProperty("spring.mail.host", ""));
        return new Admin.Overview(counts, growth, recent(0, 6, ""), config.origin().toString(), local,
                config.google().enabled(), config.github().enabled());
    }

    public Page<Person> users(int page, String search, String status) {
        String filter = switch (status) {
            case "active" -> " AND u.enabled";
            case "blocked" -> " AND NOT u.enabled";
            case "staff" -> " AND u.account_role = 'ADMIN'";
            case "" -> "";
            default -> throw new ApiException(400, "Invalid account filter.");
        };
        String where = " WHERE (LOCATE(LOWER(?), LOWER(u.full_name)) > 0 OR LOCATE(LOWER(?), u.email) > 0"
                + " OR u.id = ?)" + filter;
        long count = db.sql("SELECT COUNT(*) FROM users u" + where).params(search, search, search)
                .query(Long.class).single();
        var people = db.sql(PEOPLE + where + " ORDER BY u.created_at DESC, u.id LIMIT ? OFFSET ?")
                .params(clock.millis(), search, search, search, SIZE, offset(page)).query(AdminDirectory::user).list();
        return new Page<>(people, count, page, SIZE);
    }

    public Person person(String id) {
        return db.sql(PEOPLE + " WHERE u.id = ?").params(clock.millis(), id)
                .query(AdminDirectory::user).optional().orElseThrow(() -> new ApiException(404, "Account not found."));
    }

    private static Person user(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new Person(rs.getString(1), rs.getString(2), rs.getString(3), Role.valueOf(rs.getString(4)),
                rs.getBoolean(5), rs.getTimestamp(6).toInstant(), rs.getObject(7, Long.class), rs.getBoolean(8),
                rs.getLong(9), rs.getBoolean(10), rs.getBoolean(11), rs.getBoolean(12));
    }

    public Page<LoginSession> sessions(Member member, int page, String userId) {
        String from = """
                 FROM SPRING_SESSION s JOIN users u ON u.id = s.PRINCIPAL_NAME
                 WHERE s.EXPIRY_TIME > ? AND u.enabled AND (? = '' OR u.id = ?)
                """;
        long now = clock.millis();
        long total = db.sql("SELECT COUNT(*) " + from).params(now, userId, userId).query(Long.class).single();
        var rows = db.sql("""
                SELECT s.PRIMARY_ID, s.SESSION_ID, s.LAST_ACCESS_TIME, u.id, u.full_name, u.email, u.account_role
                """ + from + " ORDER BY s.LAST_ACCESS_TIME DESC, s.PRIMARY_ID LIMIT ? OFFSET ?")
                .params(now, userId, userId, SIZE, offset(page)).query((rs, row) ->
                        new SessionRow(rs.getString(1), rs.getString(2), rs.getLong(3), rs.getString(4),
                                rs.getString(5), rs.getString(6), Role.valueOf(rs.getString(7)))).list();
        var result = new ArrayList<LoginSession>();
        for (var item : rows) {
            // Use Spring's configured serializer. Only the unrelated PRIMARY_ID is exposed for revocation.
            Session session = sessions.findById(item.cookieId());
            if (session == null || !(session.getAttribute("account.signedInAt") instanceof Long at)) continue;
            String device = session.getAttribute("account.device");
            result.add(new LoginSession(item.reference(), item.userId(), item.name(), item.email(), item.role(),
                    device == null ? "Browser" : device, at, item.lastAccess(), member.sessionId().equals(item.cookieId())));
        }
        return new Page<>(result, total, page, SIZE);
    }

    public Page<Event> activity(int page, String type) {
        long count = db.sql("SELECT COUNT(*) FROM activity_events WHERE (? = '' OR event_type = ?)")
                .params(type, type).query(Long.class).single();
        return new Page<>(recent(offset(page), SIZE, type), count, page, SIZE);
    }

    private List<Event> recent(long offset, int size, String type) {
        return db.sql(EVENTS + " WHERE (? = '' OR e.event_type = ?) ORDER BY e.id DESC LIMIT ? OFFSET ?")
                .params(type, type, size, offset).query((rs, row) -> new Event(rs.getLong(1), rs.getLong(2),
                        rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7))).list();
    }

    private static long offset(int page) {
        return (page - 1L) * SIZE;
    }

    private record SessionRow(String reference, String cookieId, long lastAccess, String userId, String name,
                              String email, Role role) {}
}
