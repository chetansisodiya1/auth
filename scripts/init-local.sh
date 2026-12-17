#!/usr/bin/env bash
# Generate persistent, private development secrets once. Never overwrite a working setup.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p .local
if [[ -e .local/dev.env && ! -s .local/signing.pem ]] || [[ ! -e .local/dev.env && -e .local/signing.pem ]]; then
  echo "Incomplete development secrets. Restore the missing .local/dev.env or signing.pem." >&2
  exit 1
fi
if [[ ! -e .local/dev.env ]]; then
  openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out .local/signing.pem
  cat > .local/dev.env <<ENV
DB_PORT=3307
DB_NAME=chetqn_auth
DB_USER=chetqn_user
DB_PASSWORD=$(openssl rand -hex 32)
MYSQL_ROOT_PASSWORD=$(openssl rand -hex 32)
AUTH_MASTER_KEY=$(openssl rand -base64 32)
AUTH_SIGNING_KEY="file:$PWD/.local/signing.pem"
AUTH_ORIGIN=http://localhost:5173
ENV
  chmod 600 .local/dev.env
fi
echo "Development secrets are in .local/dev.env"

if [[ ! -e .local/mail.env ]]; then
  cat > .local/mail.env <<'ENV'
# Leave both blank for the local Mailpit inbox. Gmail requires 2-Step Verification.
GMAIL_ADDRESS=''
# Paste your 16-character Google App Password below, without spaces.
GMAIL_APP_PASSWORD=''
ENV
  chmod 600 .local/mail.env
fi
