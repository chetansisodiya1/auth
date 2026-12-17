#!/usr/bin/env bash
# Only restore a trusted backup to a fresh, empty Compose database.
set -euo pipefail
cd "$(dirname "$0")/.."
archive=${1:?Pass the encrypted SQL backup path}
[[ -f "$archive" ]] || { echo "Archive not found." >&2; exit 1; }
if docker compose ps --services --status running | grep -qx server; then
  echo "Start only MySQL in an isolated recovery project before restoring." >&2
  exit 1
fi
mysql_query() {
  docker compose exec -T mysql sh -eu -c '
    export MYSQL_PWD="$(cat /run/secrets/DB_PASSWORD)"
    exec mysql --batch --skip-column-names -u "$MYSQL_USER" "$MYSQL_DATABASE"
  '
}
count=$(echo 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()' | mysql_query)
[[ "$count" == 0 ]] || { echo "Restore refused. The destination contains tables." >&2; exit 1; }
# Verify the encrypted message and compressed stream before handing SQL to MySQL.
gpg --decrypt -- "$archive" | gzip -t
gpg --decrypt -- "$archive" | gzip -dc | mysql_query
echo 'SELECT COUNT(*) AS restored_accounts FROM users' | mysql_query
echo "Restore completed. Verify the restored instance before switching traffic."
