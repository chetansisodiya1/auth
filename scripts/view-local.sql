-- Chetqn Auth | Local MySQL on 127.0.0.1 port 3307
-- Run any SELECT in Workbench, or run ./scripts/view-local.sh from the project root.
-- Results contain personal information. Keep them private.

-- 1. Account counts include blocked accounts.
SELECT COUNT(*) AS total_accounts,
       COUNT(CASE WHEN account_role = 'ADMIN' THEN 1 END) AS admins,
       COUNT(CASE WHEN account_role = 'USER' THEN 1 END) AS regular_users,
       COUNT(CASE WHEN NOT enabled THEN 1 END) AS blocked,
       (SELECT COUNT(*) FROM chetqn_auth.SPRING_SESSION s
        JOIN chetqn_auth.users member_account ON member_account.id = s.PRINCIPAL_NAME
        WHERE s.EXPIRY_TIME > UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000
          AND member_account.enabled) AS active_sessions,
       (SELECT COUNT(*) FROM chetqn_auth.managed_applications) AS registered_apps,
       (SELECT COUNT(*) FROM chetqn_auth.managed_applications WHERE enabled) AS active_apps
FROM chetqn_auth.users;

-- 2. Each row is one account, even when both sign-in providers are linked.
SELECT u.full_name, u.email, u.account_role,
       IF(u.enabled, 'Active', 'Blocked') AS account_status,
       COALESCE((SELECT GROUP_CONCAT(s.provider ORDER BY s.provider SEPARATOR ', ')
                 FROM chetqn_auth.social_accounts s WHERE s.user_id = u.id), '-') AS linked_providers,
       IF(EXISTS(SELECT 1 FROM chetqn_auth.two_factor_credentials t WHERE t.user_id = u.id),
          'On', 'Off') AS authenticator
FROM chetqn_auth.users u
ORDER BY u.created_at DESC, u.id
LIMIT 50;

-- 3. Count signed-in sessions only. Guest sessions have no matching user.
SELECT u.email, COUNT(*) AS active_sessions,
       TIMESTAMPADD(SECOND, FLOOR(MAX(s.LAST_ACCESS_TIME) / 1000), '1970-01-01 00:00:00') AS last_seen_utc
FROM chetqn_auth.SPRING_SESSION s
JOIN chetqn_auth.users u ON u.id = s.PRINCIPAL_NAME
WHERE s.EXPIRY_TIME > UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000 AND u.enabled
GROUP BY u.id, u.email
ORDER BY MAX(s.LAST_ACCESS_TIME) DESC
LIMIT 50;

-- 4. The admin registry determines which clients are eligible for sign-in.
SELECT c.client_name AS application, a.website, c.scopes,
       IF(a.enabled, 'Enabled', 'Disabled') AS app_status
FROM chetqn_auth.managed_applications a
JOIN chetqn_auth.oauth2_registered_client c ON c.id = a.registered_id
ORDER BY a.created_at DESC
LIMIT 50;

-- 5. Recent activity can outlive the account that produced it.
SELECT TIMESTAMPADD(SECOND, FLOOR(e.occurred_at / 1000), '1970-01-01 00:00:00') AS event_utc,
       e.event_type, COALESCE(actor.email, '-') AS by_account,
       COALESCE(target.email, '-') AS affected_account
FROM chetqn_auth.activity_events e
LEFT JOIN chetqn_auth.users actor ON actor.id = e.actor_id
LEFT JOIN chetqn_auth.users target ON target.id = e.target_id
ORDER BY e.id DESC
LIMIT 15;
