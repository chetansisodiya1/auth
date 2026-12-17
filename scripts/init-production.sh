#!/usr/bin/env bash
# Prepare a fresh key directory for Compose. Refuse to overwrite existing secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
root="${AUTH_CONFIG_DIR:-.local/production}"
umask 077
mkdir -p "$(dirname "$root")"
if ! mkdir -m 700 "$root"; then
  echo "Choose a new AUTH_CONFIG_DIR or reuse the existing directory without reinitializing." >&2
  exit 1
fi
mkdir "$root/app"
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$root/app/signing.pem"
openssl rand -hex 32 | tr -d '\n' > "$root/database-password"
openssl rand -hex 32 | tr -d '\n' > "$root/mysql-root-password"
cat > "$root/app/production.properties" <<PROPERTIES
AUTH_MASTER_KEY=$(openssl rand -base64 32)
# Fill in the SMTP password before starting the production profile.
SMTP_PASSWORD=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
PROPERTIES
# The host parent is mode 0700. The read-only bind mounts must also work for the
# unprivileged UIDs in the MySQL and Java containers.
chmod 755 "$root/app"
chmod 644 "$root/app/"* "$root/database-password" "$root/mysql-root-password"
echo "Created $root. Complete the mail and provider settings before starting Compose."
