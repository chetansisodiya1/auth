#!/usr/bin/env bash
# Starts only loopback services. Ctrl+C stops the application processes.
set -euo pipefail
cd "$(dirname "$0")/.."
running() {
  [[ -r .local/dev.pid ]] && read -r launcher < .local/dev.pid &&
    [[ "$launcher" =~ ^[1-9][0-9]*$ ]] && kill -0 "$launcher" 2>/dev/null
}
if [[ "${1:-}" == "--stop" ]]; then
  if running; then
    # Only the launcher that created this file can stop its own child processes.
    touch .local/dev.stop
    echo "Requested local shutdown. MySQL and Mailpit will stay available."
  else
    echo "The local launcher is not running."
  fi
  exit 0
fi
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != "--external-db" ) ]]; then
  echo "Usage: ./scripts/dev.sh [--external-db | --stop]" >&2
  exit 1
fi
if running; then
  echo "Already running. Use http://localhost:5173 or ./scripts/dev.sh --stop."
  exit 0
fi

scripts/init-local.sh
pids=()
cleanup() {
  if (( ${#pids[@]} )); then
    kill "${pids[@]}" 2>/dev/null || true
    wait || true
  fi
  rm -f .local/dev.pid .local/dev.stop
}
trap cleanup EXIT
trap 'exit 130' INT TERM
rm -f .local/dev.stop
echo "$$" > .local/dev.pid
if [[ "${1:-}" == "--external-db" ]]; then
  docker compose --env-file .local/dev.env -f compose.local.yaml up -d --wait mailpit
else
  docker compose --env-file .local/dev.env -f compose.local.yaml up -d --wait
fi
[[ -x frontend/node_modules/.bin/vite ]] || (cd frontend && npm ci)
(cd server && ./mvnw -B -ntp -DskipTests package)
cp server/target/chetqn-auth.jar .local/dev-server.jar.new
mv .local/dev-server.jar.new .local/dev-server.jar
[[ ! -f .local/dev.stop ]] || exit 0
(
  set -a
  source .local/dev.env
  if [[ -f .local/providers.env ]]; then source .local/providers.env; fi
  source .local/mail.env
  if [[ -n "${GMAIL_ADDRESS:-}" || -n "${GMAIL_APP_PASSWORD:-}" ]]; then
    if [[ ! "$GMAIL_ADDRESS" =~ ^[^[:space:]@]+@[^[:space:]@]+$ || ! "${GMAIL_APP_PASSWORD// /}" =~ ^[A-Za-z0-9]{16}$ ]]; then
      echo "Check GMAIL_ADDRESS and the 16-character Google App Password in .local/mail.env." >&2
      exit 1
    fi
    SMTP_HOST=smtp.gmail.com
    SMTP_PORT=587
    SMTP_USERNAME="$GMAIL_ADDRESS"
    SMTP_PASSWORD="${GMAIL_APP_PASSWORD// /}"
    MAIL_FROM="$GMAIL_ADDRESS"
    SMTP_SECURE=true
    echo "Mail delivery set to Gmail with mandatory STARTTLS."
  else
    echo "Read local mail at http://127.0.0.1:8025"
  fi
  set +a
  unset MYSQL_ROOT_PASSWORD GMAIL_ADDRESS GMAIL_APP_PASSWORD NOTES_SECRET LINKS_SECRET
  exec java -jar .local/dev-server.jar
) &
pids+=("$!")
(
  cd frontend
  export AUTH_API_TARGET=http://127.0.0.1:8080
  exec node node_modules/vite/bin/vite.js --host localhost --port 5173 --strictPort
) &
pids+=("$!")
for i in {1..90}; do
  [[ ! -f .local/dev.stop ]] || exit 0
  for pid in "${pids[@]}"; do kill -0 "$pid" 2>/dev/null || exit 1; done
  if curl -fsS --max-time 2 http://127.0.0.1:8080/actuator/health >/dev/null 2>&1 &&
     curl -fsS --max-time 2 http://localhost:5173/.well-known/openid-configuration >/dev/null 2>&1; then break; fi
  if [[ $i == 90 ]]; then echo "Service startup timed out." >&2; exit 1; fi
  sleep 1
done
echo "Sign in at http://localhost:5173. Stop with Ctrl+C."
while [[ ! -f .local/dev.stop ]]; do
  for pid in "${pids[@]}"; do kill -0 "$pid" 2>/dev/null || exit 1; done
  sleep 2
done
