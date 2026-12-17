# Deploy Chetqn Auth

The production stack runs Caddy, one Spring Boot service and MySQL 9.7 on one Docker Compose host. Caddy serves the React build and terminates HTTPS. The database has a private network and a persistent volume. Only Caddy publishes host ports. The local sample apps and Mailpit are excluded.

## Before starting

The GitHub repository can stay private while the login site is public. To deploy from a private repository, give the host read-only access to this repository with a [GitHub deploy key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys#deploy-keys), or copy a release built by your CI system. Keep the private key on the host, outside the checkout. Create the production credentials separately on that host.

Use a trusted Linux host with Docker Engine, Compose v2, OpenSSL, reliable clock synchronization and space for the database and image builds. Plan encrypted off-host backups and test a restore. Restrict SSH and expose only the required traffic. For public HTTPS, point a dedicated hostname such as `auth.example.com` at this host. Make TCP 80 and 443 reachable for Caddy. Remove stale AAAA records if IPv6 is unavailable.

Choose a stable origin for the issuer. Changing it changes the identity namespace used by every connected app. The standard setup assumes Caddy is the public edge. Keep Spring Boot off the public network. If you introduce another proxy, configure the trusted forwarding chain explicitly and verify client IP limits, redirects and secure cookies.

Run commands from the project root, with deployment access limited to trusted operators.

```sh
umask 077
cp -n .env.example .env
./scripts/init-production.sh
```

The initializer refuses to overwrite an existing directory. It defaults to `.local/production`. To use a private external directory, set the same absolute `AUTH_CONFIG_DIR` in your shell before initialization and in `.env` for Compose. The initializer reads its process environment. Keep the parent directory mode 0700. The generated files inside it are readable by unprivileged container users through read-only mounts.

### Public settings

Edit `.env` using [.env.example](../.env.example) as a template.

| Setting | Required value |
| --- | --- |
| `AUTH_DOMAIN` | Public hostname without scheme, port or path |
| `AUTH_ORIGIN` | Exact `https://` origin for that hostname, with no trailing slash |
| `SMTP_HOST`, `SMTP_PORT` | SMTP submission server supporting STARTTLS, normally port 587 |
| `SMTP_USERNAME`, `MAIL_FROM` | SMTP login name and verified sender address |
| `AUTH_CONFIG_DIR` | Protected directory prepared above |
| `HTTP_BIND`, `HTTPS_BIND` | Default host ports 80 and 443 |

Resend SMTP is one option. Verify the sender domain and configure the provider's DNS records. The production profile requires SMTP authentication, STARTTLS and certificate hostname validation. Empty mail settings fail startup. Health checks do not send mail.

### Private settings

Edit `app/production.properties` inside the private directory. This is a Java properties file. Use literal values with appropriate properties escaping, without shell quotes. Supply `SMTP_PASSWORD`. Optionally set `GOOGLE_CLIENT_ID` with `GOOGLE_CLIENT_SECRET`, and `GITHUB_CLIENT_ID` with `GITHUB_CLIENT_SECRET`. Leave both values blank for a disabled provider.

Configure the external providers with the exact public callback URLs, replacing the example hostname.

- Google Web application uses `https://auth.example.com/login/oauth2/code/google`.
- GitHub OAuth App uses `https://auth.example.com/login/oauth2/code/github`.

Keep `AUTH_MASTER_KEY`, `app/signing.pem`, `database-password` and `mysql-root-password` private. The generated master key protects TOTP secrets and keyed digests. Replacing it without a migration can lock users out. Protect a separate encrypted copy of the configuration directory and deployment settings. Database backups do not include these files.

If an editor replaces a file with a new one, ensure the container user can still read the mounted file. Do not loosen permissions on the host's private parent directory. Never place secrets in `frontend/`, image build arguments, tracked files, shell history or support logs.

## Upgrade an existing database

Skip this section for a fresh production volume. Its [initial grants](../scripts/mysql-grants.sql) already include the permission for V5. For an existing installation, verify the database and volume, record an encrypted backup and test the upgrade on a restored copy. Keep the old server stopped during the role migration.

V5 renames the V4 setup table to `admin_setup`. MySQL requires permission to drop the old name as part of the rename. An existing restricted installation using the previous grants needs this table-specific grant **before** starting the new server. Have the database administrator apply it to the actual application account. Use the host part from your installation.

```sql
GRANT CREATE, DROP ON chetqn_auth.owner_setup TO 'chetqn_user'@'%';
```

The historical table name is used only during the upgrade. After verifying V5, the database administrator can revoke this explicit table grant with `REVOKE CREATE, DROP ON chetqn_auth.owner_setup FROM 'chetqn_user'@'%'`. Leave the schema-level application grants intact. Do not rerun the fresh-volume initialization script against a populated database.

V5 preserves account IDs, profile data, sign-in methods, authenticator enrollment, recovery codes and applications. It converts all previous administrative accounts to `ADMIN`, increments their security version and expires old setup keys. Have administrators sign in again. Normal users stay `USER`.

## Activate the first admin and register apps

After [launching the deployment](#launch-and-verify), check whether an admin already exists. Everyone starts as `USER` in a fresh database. A server operator can activate the first admin once.

1. Sign in at `https://auth.example.com`, open **Security**, set up an authenticator, store the recovery codes and copy the **Account ID**.
2. On the server, run `./scripts/admin.sh --production` and enter the production Account ID. The one-time key expires after ten minutes. Keep it out of chat and logs.
3. Refresh **Security**, choose **Activate admin access** and enter the key and a fresh authenticator code. The account becomes `ADMIN`.
4. Open **Admin panel**. Successful activation unlocks the panel for 15 minutes. On later visits, unlock it with a fresh authenticator code. Each privileged change requires a new code.
5. Open **Applications → Register application** for each trusted app.

| Field | Value |
| --- | --- |
| Application name | Shown on the sign-in screen, up to 64 characters |
| Website URL | Exact HTTPS site address |
| Callback URL | Exact HTTPS redirect URI, including port and path |
| Logo | Optional square JPG, PNG or WebP, stored as 256 × 256 JPEG |
| Scopes | `openid` plus `profile` and/or `email` as needed |

The server generates the Client ID (`ca_…`) and a Client Secret. The secret is shown only once. Store it in the relying party's server secret store and keep it out of frontend code, build arguments and tracked files.

- Every admin can grant or remove admin access under **Users**. The target must be active and have an authenticator for promotion. Every new admin can also remove your admin access. Self-demotion and self-blocking are forbidden.
- Editing a callback or scopes, rotating a secret or disabling the app invalidates its pending requests and stored grants. Revoking a single central session ends that session.
- Registered apps use server-side HTTP Basic client authentication and the authorization code flow with S256 PKCE. Register only first-party apps you trust to receive claims without an additional consent screen. See [the client flow](ARCHITECTURE.md#integrating-a-trusted-app).
- The application registry lives in MySQL. No `clients.properties` file needs to be created or backed up separately; the database backup covers it.

### Keeping admin access after deployment

A fresh production database has its own accounts. An email address with admin access locally starts as an ordinary account there. Use the production Account ID and the nomination command on the production host. An update that reuses the existing database preserves administrator access. If an upgrade appears to remove all users, first check the Compose project, database volume and private configuration.

Keep an encrypted, recoverable backup of the authenticator and test the restore. Store the eight single-use recovery codes separately. A recovery code can complete account sign-in. Unlocking the admin panel and making privileged changes require fresh authenticator codes. An admin cannot disable their own authenticator, and the setup script refuses further nominations while an admin exists.

If a code fails, check the selected authenticator entry, clock synchronization and the original `AUTH_MASTER_KEY` for this database. A code used at sign-in cannot be reused for unlocking the panel. Password resets preserve the second factor.

If a phone is lost, restore the original authenticator entry from a trusted backup. If another trusted admin is available and the affected person has recovery codes, confirm their identity independently before changing access. The other admin can demote the affected account to `USER`. That person can sign in with a recovery code, use another proof to disable the lost authenticator, enroll the replacement and save the new recovery codes. The trusted admin can then promote them again. A sole admin without a recoverable authenticator needs separately verified operator recovery. There is no automatic bypass.

## Launch and verify

```sh
docker compose config --quiet
docker compose build
docker compose up -d --wait --wait-timeout 180
docker compose ps
docker compose exec -T web caddy validate --config /etc/caddy/Caddyfile
docker compose exec -T server wget -qO- http://127.0.0.1:8080/actuator/health
curl -fsS https://auth.example.com/.well-known/openid-configuration
curl -fsS https://auth.example.com/oauth2/jwks
```

Use the real hostname in the last two commands. Confirm the exact issuer, endpoints and an ES256 public key. Public `/actuator/health` must return 404. Check the browser's `__Host-CHETQN` session cookie for Secure, HttpOnly, SameSite=Lax, path `/` and no Domain. Exercise signup, actual mail delivery, reset, each configured provider, second factor, two connected apps and logout before directing users to the service.

Caddy stores certificates and state in the `caddy_data` and `caddy_config` volumes. The server runs as UID 10001 with a read-only filesystem and a temporary `/tmp`. Production JDBC requires TLS. For a remote managed database, configure CA trust and `VERIFY_IDENTITY` with a matching database hostname.

On a fresh MySQL volume, [mysql-grants.sql](../scripts/mysql-grants.sql) limits the application user to data operations and the schema changes needed by Flyway. Existing volumes retain their current grants. Review the grants for `chetqn_user` when adopting this configuration or adding a migration that requires new privileges.

Keep request logging and token-level debug logging disabled. Never log cookies, callback queries, reset URLs, code values or request bodies. Monitor container health, disk space, certificate expiry and the sanitized mail failure events. A mail outage requires resending a code or requesting a new reset link after service recovery.

## Configuration and key changes

Changes to app or provider settings take effect after recreating the server. Recreate the web service when its environment or Caddy configuration changes.

```sh
docker compose up -d --force-recreate --wait server
```

Manage clients in **Admin → Applications**. Disabling a client, changing its callback or scopes, or rotating its secret invalidates its stored grants and pending authorization requests immediately. Coordinate a secret change with the relying party. Previously issued self-contained tokens may still validate offline until expiry. MySQL's password files are used at first initialization. Rotating a database password requires a coordinated MySQL account change and file update.

### Signing-key rotation

Back up the active key securely before making changes. Generate the replacement inside the private directory. These commands show the default path and assume no rotation is in progress.

```sh
(
  set -eu
  cd .local/production/app
  test ! -e previous-public.pem
  test ! -e signing-next.pem
  openssl pkey -in signing.pem -pubout -out previous-public.pem
  openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out signing-next.pem
  chmod 644 previous-public.pem signing-next.pem
)
```

Add `AUTH_PREVIOUS_PUBLIC_KEY=file:/run/chetqn/previous-public.pem` to `app/production.properties`. Replace `signing.pem` atomically with `signing-next.pem` in the same directory and recreate the server. Verify that JWKS includes both key IDs and new tokens use the new key. Retain the previous public key for at least the longest token lifetime plus clock skew and client cache time. Then remove the setting, recreate the server, verify discovery and retire the old public key. An actual compromise requires a separate incident response and coordinated trust changes.

## Backup and recovery

Use GnuPG with a verified encryption key. Keep the decryption key on a separate recovery system. Import only the verified public key on the backup host. Use its full fingerprint and a protected destination. Avoid schema changes during a dump.

```sh
export BACKUP_RECIPIENT='<full verified public key fingerprint>'
export BACKUP_DIR=/secure-backups/chetqn
./scripts/backup.sh
```

[backup.sh](../scripts/backup.sh) writes a compressed, encrypted SQL dump. It includes schema, Flyway history, accounts, provider identities, authenticator records, recovery-code digests and registered clients. It omits live sessions, provider state, incomplete logins, verification and reset credentials, parked app requests and issued grants. Protect the archive against replacement, retain independent copies off-host and validate restore drills regularly. Protect the matching master key and private configuration separately.

Restore only a trusted archive on an isolated host with the matching private configuration and release. Ensure a unique Compose project name, isolated traffic and an empty database volume. On a recovery system with the decryption key, run

```sh
export COMPOSE_PROJECT_NAME=chetqn-recovery
docker compose up -d --wait mysql
./scripts/restore.sh '/secure-backups/chetqn/<archive>.sql.gz.gpg'
docker compose up -d --build --wait server
docker compose exec -T server wget -qO- http://127.0.0.1:8080/actuator/health
```

Replace the archive placeholder with the actual filename. [restore.sh](../scripts/restore.sh) checks the encrypted and compressed stream first. It refuses a running server or a database that contains tables. A failed SQL import can leave a partial database. Retry in a fresh isolated project.

Check account counts, migration checksums, client settings, signing keys and sample logins before switching traffic. Users must sign in again. A historical snapshot may contain subsequently changed passwords or previously consumed recovery codes. Reconcile security changes after the backup time before reopening access. Confirm notification delivery in a controlled environment. Keep the old installation isolated for rollback.

## Release and rollback

Record the release, image IDs, config version and backup location. Build the replacement, verify the migrations against a restored copy and take a fresh encrypted backup before cutover. Use `docker compose up -d --build --wait` to apply an approved release. Recheck the issuer, health and end-to-end login.

For a compatible schema, redeploy the previous image pair and its matching configuration. For an incompatible migration, restore the prior release into a separate empty database and reconcile writes made since the snapshot before switching traffic. Never edit applied Flyway migrations or remove the active data volume to roll back.
