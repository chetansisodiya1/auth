#!/usr/bin/env bash
# Print the bundled local database report. Never start services or fall back to a host database.
set -euo pipefail
cd "$(dirname "$0")/.."
exec docker compose -p chetqn-auth-local --env-file .local/dev.env -f compose.local.yaml \
  exec -T mysql sh -eu -c '
    test "$MYSQL_DATABASE" = chetqn_auth && test "$MYSQL_USER" = chetqn_user || {
      echo "Expected the local Chetqn Auth database and application user." >&2
      exit 1
    }
    export MYSQL_PWD="$MYSQL_PASSWORD"
    exec mysql --no-defaults --table --default-character-set=utf8mb4 \
      --init-command="SET SESSION TRANSACTION READ ONLY" -u "$MYSQL_USER" "$MYSQL_DATABASE"
  ' < scripts/view-local.sql
