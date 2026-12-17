#!/usr/bin/env bash
# Encrypt a consistent logical backup with an independently verified public key.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
recipient=${BACKUP_RECIPIENT:?Set BACKUP_RECIPIENT to a verified full GPG key fingerprint}
if [[ ! "$recipient" =~ ^([[:xdigit:]]{40}|[[:xdigit:]]{64})$ ]]; then
  echo "Use the full public key fingerprint." >&2
  exit 1
fi
directory="${BACKUP_DIR:-.local/backups}"
mkdir -p "$directory"
output="$directory/chetqn-$(date -u +%Y%m%dT%H%M%SZ).sql.gz.gpg"
temporary=$(mktemp "$directory/.backup.XXXXXX")
trap 'rm -f "$temporary"' EXIT
# Store the full schema, but do not resurrect sessions or short-lived credentials on restore.
docker compose exec -T mysql sh -eu -c '
  export MYSQL_PWD="$(cat /run/secrets/DB_PASSWORD)"
  mysqldump --user="$MYSQL_USER" --skip-masking-policies --no-tablespaces --set-gtid-purged=OFF --skip-add-drop-table \
    --no-data --skip-lock-tables "$MYSQL_DATABASE"
  mysqldump --user="$MYSQL_USER" --skip-masking-policies --no-tablespaces --set-gtid-purged=OFF --skip-add-drop-table \
    --single-transaction --quick --no-create-info --hex-blob --skip-add-locks \
    --ignore-table="$MYSQL_DATABASE.SPRING_SESSION" --ignore-table="$MYSQL_DATABASE.SPRING_SESSION_ATTRIBUTES" \
    --ignore-table="$MYSQL_DATABASE.admin_setup" --ignore-table="$MYSQL_DATABASE.owner_setup" \
    --ignore-table="$MYSQL_DATABASE.authorization_requests" --ignore-table="$MYSQL_DATABASE.oauth2_authorization" \
    --ignore-table="$MYSQL_DATABASE.login_challenges" --ignore-table="$MYSQL_DATABASE.password_reset_tokens" \
    --ignore-table="$MYSQL_DATABASE.email_verifications" "$MYSQL_DATABASE"
' | gzip -c | gpg --batch --no-auto-key-locate --trust-model always --encrypt --recipient "$recipient" > "$temporary"
ln "$temporary" "$output"
echo "$output"
