#!/usr/bin/env bash
# Bootstrap the first admin only. Other admins are appointed through the panel.
set -euo pipefail
set +x
umask 077
cd "$(dirname "$0")/.."
if [[ $# -gt 1 ]]; then
  echo "Usage: ./scripts/admin.sh [--production | --external-db]" >&2
  exit 1
fi

database() {
  case "$mode" in
    local)
      docker compose --env-file .local/dev.env -f compose.local.yaml exec -T mysql sh -eu -c '
        export MYSQL_PWD="$MYSQL_PASSWORD"
        exec mysql -N -B -u "$MYSQL_USER" "$MYSQL_DATABASE"'
      ;;
    --production)
      docker compose exec -T mysql sh -eu -c '
        export MYSQL_PWD="$(cat /run/secrets/DB_PASSWORD)"
        exec mysql -N -B -u "$MYSQL_USER" "$MYSQL_DATABASE"'
      ;;
    --external-db)
      (
        source .local/dev.env
        export MYSQL_PWD="$DB_PASSWORD"
        exec mysql -N -B -h "${DB_HOST:-127.0.0.1}" -P "$DB_PORT" -u "$DB_USER" "$DB_NAME"
      )
      ;;
    *) echo "Usage: ./scripts/admin.sh [--production | --external-db]" >&2; return 1;;
  esac
}

mode="${1:-local}"
admins=$(database <<< "SELECT COUNT(*) FROM users WHERE account_role = 'ADMIN';")
if [[ "$admins" != 0 ]]; then
  echo "Admin setup is closed. An existing admin can grant access in Admin panel → Users." >&2
  exit 1
fi
echo "Sign in, enable your authenticator and copy your Account ID from Security."
read -r -p 'Account ID: ' account
if [[ ! "$account" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]]; then
  echo "Invalid account ID." >&2
  exit 1
fi
key=$(openssl rand -hex 32)
digest=$(printf '%s' "$key" | openssl dgst -sha256 -r | cut -d' ' -f1)
[[ "$digest" =~ ^[0-9a-f]{64}$ ]]
changed=$(database <<SQL
INSERT INTO admin_setup (slot, user_id, proof_digest, expires_at)
SELECT 1, u.id, UNHEX('$digest'), UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000 + 600000
FROM users u JOIN two_factor_credentials t ON t.user_id = u.id
WHERE u.id = '$account' AND u.enabled AND u.account_role = 'USER'
  AND NOT EXISTS (SELECT 1 FROM users WHERE account_role = 'ADMIN')
ON DUPLICATE KEY UPDATE user_id='$account', proof_digest=UNHEX('$digest'),
  expires_at=UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000 + 600000;
SELECT ROW_COUNT();
SQL
)
if [[ "$changed" != 1 && "$changed" != 2 ]]; then
  echo "No eligible user. Check the ID, authenticator and whether an admin already exists." >&2
  exit 1
fi
printf 'Refresh Security and choose Activate admin access. This key expires in 10 minutes.\n%s\n' "$key"
echo "Keep this terminal private. Never paste the key into chat."
