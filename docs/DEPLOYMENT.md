# Deploy Chetqn Auth

This guide runs Chetqn Auth on one Linux server with Docker Compose. **Your GitHub repository can stay private.** Visitors only need access to the login site.

[Prepare](#before-starting) · [First setup](#create-the-production-settings) · [Upgrade](#upgrade-an-existing-database) · [Launch](#launch-and-verify) · [Admin access](#activate-the-first-admin-and-register-apps) · [Backups](#backup-and-recovery) · [Rollback](#release-and-rollback)

| Service in [compose.yaml](../compose.yaml) | What it does | Public access |
| --- | --- | --- |
| `web` | Caddy serves the React build, manages HTTPS and forwards login and API requests. | TCP ports 80 and 443 |
| `server` | Spring Boot checks accounts, sends email and issues tokens. | Private, port 8080 |
| `mysql` | MySQL 9.7 stores accounts, sessions and registered apps in a Docker volume. | Private, port 3306 |

Use [local development](LOCAL.md) to run the app on a laptop. Production uses separate keys, a separate database and a real mail service.

## Before starting

1. **Choose a permanent address.** This guide uses `auth.example.com`. Replace it with your hostname throughout. The full address, `https://auth.example.com`, is the issuer that connected apps trust. Changing it later affects how those apps identify users.
2. **Prepare the host.** Install Docker Engine, Compose v2, Bash, OpenSSL and curl. Install GnuPG and gzip for backups. Keep the clock in sync. Leave space for builds, MySQL and backups.
3. **Set up DNS and the firewall.** Point the hostname to the server. Remove a stale IPv6 record if the host cannot accept IPv6. Allow public TCP ports 80 and 443. Restrict SSH to trusted operators. Keep the database and Java ports private.
4. **Prepare email.** Choose an SMTP service that supports authentication and STARTTLS. Verify the sender address or domain and add the DNS records your provider requires.
5. **Get the release.** Use a [read-only GitHub deploy key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys#deploy-keys) or transfer a release from your build system. Keep the deploy key outside the project folder.
6. **Plan recovery.** Decide where you will store encrypted database backups and separate copies of the private settings. Test recovery before accepting real users.

Run the commands below in the project folder on the deployment host. This setup assumes [Caddy](../Caddyfile) receives traffic directly. If you add another proxy, configure which forwarded headers to trust and verify client addresses, redirects and cookies again.

## Create the production settings

**Use these commands once for a new installation.** For an existing server, keep its matching configuration and go to [Upgrade an existing database](#upgrade-an-existing-database).

```sh
umask 077
cp -n .env.example .env
./scripts/init-production.sh
```

[init-production.sh](../scripts/init-production.sh) creates `.local/production/` and refuses to overwrite an existing directory. If you want a different location, export `AUTH_CONFIG_DIR` with an absolute path **before** running the script. Put the same path in `.env` for Compose. The script reads your shell environment.

### Set the site and mail addresses

Edit the private `.env` file. Use [.env.example](../.env.example) as a reference.

| Setting | What to enter |
| --- | --- |
| `AUTH_DOMAIN` | The public hostname, such as `auth.example.com` |
| `AUTH_ORIGIN` | The same host with `https://` and no trailing slash or path |
| `SMTP_HOST` and `SMTP_PORT` | Your provider's SMTP server and STARTTLS port, usually `587` |
| `SMTP_USERNAME` | The login name your mail provider gives you |
| `MAIL_FROM` | A verified sender address |
| `AUTH_CONFIG_DIR` | The private directory created above |
| `HTTP_BIND` and `HTTPS_BIND` | Host ports. Keep `80` and `443` for the standard setup. |

### Set passwords and provider keys

Open `.local/production/app/production.properties` in a private editor. If you chose a different directory, use its `app/production.properties`. This is a Java properties file. Enter values after `=` without shell quotes. Escape special characters such as backslashes using Java properties rules.

| Entry | What to do |
| --- | --- |
| `AUTH_MASTER_KEY` | Keep the generated value. It protects authenticator secrets and verification records. |
| `SMTP_PASSWORD` | Required. Enter the SMTP password or sending key from your mail provider. |
| `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | Optional. Use a Google OAuth web application for this production site. |
| `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` | Optional. Use a GitHub OAuth App for this production site. |

Leave both values blank to disable a provider. If you enable one, set both values and register the exact callback in the provider's console.

| Provider | Example callback |
| --- | --- |
| Google | `https://auth.example.com/login/oauth2/code/google` |
| GitHub | `https://auth.example.com/login/oauth2/code/github` |

Production requires the mail settings even if you use social sign-in. The server checks the mail server's certificate and requires STARTTLS. A successful startup alone cannot confirm delivery.

### Protect the private files

- Keep the top-level private directory at mode `0700`. The files inside have permissions that let the container users read their read-only mounts. If an editor replaces a file, check that the container can still read it. Keep the parent directory private.
- Store an encrypted copy of `.env` and the complete private directory separately from the database backup. Include `app/signing.pem`, `app/production.properties`, `database-password` and `mysql-root-password`.
- Replacing `AUTH_MASTER_KEY` without migrating protected data can lock users out. Generating new files will not recover the old keys.
- Keep real credentials out of Git, React, Docker build arguments, shell history, chat and logs.

## Upgrade an existing database

**Fresh database?** Continue to [Launch and verify](#launch-and-verify). MySQL applies [mysql-grants.sql](../scripts/mysql-grants.sql) when it first creates the volume. It gives the app account the data and schema permissions needed by the current migrations.

**Existing database?** Confirm the Compose project, volume and keys. Take an [encrypted backup](#backup-and-recovery), test the update on a restored copy and stop the old server during the role change. Existing volumes retain their original permissions. Never rerun the fresh-volume setup on a populated database.

### Moving from V4 to V5

[Migration V5](../server/src/main/resources/db/migration/V5__admin_and_user_roles.sql) renames the old setup table to `admin_setup`. MySQL requires permission to drop the old table name as part of a rename. If the existing app account lacks that permission, a database administrator should grant it on that table before the new server starts. Match the username and host to the actual installation.

```sql
GRANT CREATE, DROP ON chetqn_auth.owner_setup TO 'chetqn_user'@'%';
```

After V5 succeeds, the database administrator can remove that specific grant if it was added for the upgrade. Keep the database-wide application permissions.

```sql
REVOKE CREATE, DROP ON chetqn_auth.owner_setup FROM 'chetqn_user'@'%';
```

V5 preserves account IDs, profiles, sign-in methods, authenticators, recovery codes and apps. It gives previous administrators the `ADMIN` role and expires the old setup keys. Admins must sign in again. Regular users remain `USER`. Keep applied Flyway migration files unchanged.

## Launch and verify

Build the release and wait for the services to start.

```sh
docker compose config --quiet
docker compose build
docker compose up -d --wait --wait-timeout 180
docker compose ps
```

Check Caddy, the internal health endpoint and the public sign-in settings. Replace the example hostname in the last three commands.

```sh
docker compose exec -T web caddy validate --config /etc/caddy/Caddyfile
docker compose exec -T server wget -qO- http://127.0.0.1:8080/actuator/health
curl -fsS https://auth.example.com/.well-known/openid-configuration
curl -fsS https://auth.example.com/oauth2/jwks
curl -sS -o /dev/null -w '%{http_code}\n' https://auth.example.com/actuator/health
```

| Check | Expected result |
| --- | --- |
| Containers | MySQL and Spring Boot are healthy. Caddy is running and its configuration is valid. |
| Internal health | The server returns `UP`. |
| Discovery | The issuer exactly matches `AUTH_ORIGIN`. The login and token URLs use the same public site. |
| Public keys | The key set includes the active ES256 public key. |
| Public health URL | Caddy returns `404`. |
| Browser cookie | `__Host-CHETQN` has `Secure`, `HttpOnly`, `SameSite=Lax` and path `/`. It has no `Domain` attribute. |

Use a test account you control. Check sign-up, actual email delivery, reset links, every enabled provider, two-step verification and sign-out. After registering apps, try [signing in to two websites](ARCHITECTURE.md#a-connected-sign-in) in one browser before you invite users.

Caddy keeps its certificates and settings in `caddy_data` and `caddy_config`. The Java container runs as user `10001` with a read-only filesystem and a temporary `/tmp`. Production MySQL connections require TLS. For a managed database, configure a trusted certificate authority and `VERIFY_IDENTITY` with the correct database hostname.

## Activate the first admin and register apps

A new production database has its own accounts. Using the same email as your local admin creates a regular user on the new site. An update that keeps the existing database also keeps its admin roles.

### First admin

1. Sign in on the production site. In **Security**, set up an authenticator, save the eight recovery codes and copy your production **Account ID**.
2. On the production host, run `./scripts/admin.sh --production`. Enter that ID. The private setup key works once and expires in 10 minutes.
3. Refresh **Security**. Select **Activate admin access**. Enter the key and a fresh authenticator code. If you signed in more than 15 minutes ago, sign in again first.
4. Open **Admin panel**. Activation unlocks the panel for 15 minutes. Later unlocks and each admin change need a fresh authenticator code.

Once an admin exists, the script stops issuing keys. To add an admin, open **Users → Manage access → Grant admin access**. The person must have an active account and an authenticator. All admins have equal access. Another admin can remove your role. You cannot remove your own role or block yourself.

### Register a website

Open **Admin panel → Applications → Register application**. Add only websites you trust. There is no separate consent screen before the website receives the approved account details.

| Field | Example or rule |
| --- | --- |
| Application name | `My Blog`, up to 64 characters |
| Website URL | `https://blog.example.com` |
| Callback URL | `https://blog.example.com/auth/callback`. It must match the app's backend route exactly. |
| Logo | Optional JPG, PNG or WebP. The editor crops it to a square. |
| Scopes | Include `openid`. Add `profile` for the name and `email` for the verified email if needed. |

Confirm with your authenticator. Save the client ID and the secret in the website's private backend settings. The secret appears once. Follow [Integrating a trusted app](ARCHITECTURE.md#integrating-a-trusted-app) to finish sign-in. The registry is in MySQL and is included in the database backup.

### Keep admin access recoverable

Keep a protected backup of the authenticator and test that you can restore it. Store recovery codes separately. A recovery code can finish account sign-in. **Admin access still needs a fresh authenticator code.**

| Problem | What to do |
| --- | --- |
| A code fails | Check the selected account and time on the server and phone. Wait for a new code after each successful use. If many users are affected, verify the original master key. |
| Users seem to be missing after an update | Check the Compose project, database volume and private directory before creating accounts or changing keys. |
| An admin loses a phone | Restore the authenticator from a trusted backup. A password reset keeps the second step enabled. |
| A second trusted admin can help | Verify the person's identity independently. The other admin can remove the affected account's admin role. The user can use one recovery code to sign in and a different proof to disable the old authenticator. Set up a replacement, save the new codes and grant admin access again. |
| The only admin loses the authenticator and its backup | The panel has no automatic bypass. The setup script stays closed. The server operator needs to verify identity and plan recovery separately. |

## Configuration and key changes

Recreate the affected service after changing its settings. For mail or provider changes, run the following command and test the changed feature.

```sh
docker compose up -d --force-recreate --wait server
```

Recreate `web` if its environment changes. Rebuild it if the frontend changes. Monitor disk space, certificate expiry, container health and mail delivery failures. Keep request logging and token debugging off. Never log cookies, callback queries, reset links, codes or request bodies.

- **App secrets.** Rotate them in **Admin panel → Applications**. Update the connected app's backend at the same time. Changing the callback, scopes, enabled status or secret clears pending requests and stored grants. Apps that validate signed tokens locally can still accept them until expiry.
- **MySQL passwords.** The image reads the initial password files when it creates the database. Coordinate any later change to the MySQL account with the corresponding file and service updates.
- **Master key.** Keep the existing value with its database. Signing key rotation below does not change the master key.

### Rotate the signing key

For a planned change, first back up the current key securely. The commands below use the default private directory. Stop if an earlier rotation is still in progress.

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

1. Add `AUTH_PREVIOUS_PUBLIC_KEY=file:/run/chetqn/previous-public.pem` to `app/production.properties` inside the private directory.
2. Once the old private key is backed up, replace `signing.pem` with `signing-next.pem` using a rename in that same directory. Recreate `server`.
3. Check that `/oauth2/jwks` lists both public key IDs and newly issued tokens use the new ID. Check login in the connected apps.
4. Keep the previous public key available for at least the longest token lifetime plus clock differences and client cache time. Then remove the setting, recreate `server`, verify the public keys and retire the old public key file.

If a private key may have leaked, treat it as a security incident. Coordinate removal of trust in that key with every connected app.

## Backup and recovery

You need both **an encrypted database backup** and **a separately protected copy of the matching settings and keys**. A Git checkout alone cannot recover users.

### Back up the production database

On the backup host, import the verified public GPG key of the person or system that can recover the data. Keep the decryption key on a separate recovery system. Use the full verified fingerprint below. Choose a private, writable directory and avoid schema changes during the backup.

```sh
export BACKUP_RECIPIENT='<full verified public key fingerprint>'
export BACKUP_DIR=/secure-backups/chetqn
./scripts/backup.sh
```

[backup.sh](../scripts/backup.sh) prints the path to a compressed, encrypted SQL archive. Protect the archive from tampering, keep independent copies off the server and test a restore regularly.

| Included | Left out |
| --- | --- |
| Tables, Flyway history, accounts, roles, linked identities and registered apps | Live sessions, first admin keys, pending requests, email codes, password reset links and issued grants |
| Authenticator records, recovery code hashes and activity history | Private settings, master key, signing key and mail credentials |

### Restore on an isolated host

Use a trusted archive, the matching release, the matching private settings and an empty database. Keep public traffic away. Use a new Compose project name for each recovery attempt. The recovery system needs access to the GPG decryption key.

Replace the archive path below. Run the commands one at a time. **If the import fails, stop before starting the server.**

```sh
export COMPOSE_PROJECT_NAME=chetqn-recovery
docker compose up -d --wait mysql
./scripts/restore.sh '/secure-backups/chetqn/<archive>.sql.gz.gpg'
docker compose up -d --build --wait server
docker compose exec -T server wget -qO- http://127.0.0.1:8080/actuator/health
```

[restore.sh](../scripts/restore.sh) refuses to import while the server is running or the destination has tables. It checks decryption and compression before the import. A failed import can leave some tables behind. Retry with a fresh isolated project.

Before switching traffic, verify the account counts, migration checksums, app settings, signing keys and test logins. Check mail in a controlled environment. Users will need to sign in again. A backup can bring back old passwords, revoked roles or used recovery codes. Review all security changes since the backup and apply them again where needed.

## Release and rollback

Record the release, image IDs, settings version and backup location. Test the new release and migrations on a restored copy. Take a fresh encrypted backup before changing the live site.

For an approved update, run `docker compose up -d --build --wait` from the release folder. Repeat the [launch checks](#launch-and-verify). Keep the old installation isolated until the new one is verified.

If the old release supports the current database schema, restore its images and matching settings. Otherwise, restore the earlier release and backup into a separate empty database. Review changes made since the backup before switching traffic back. Keep the live volume intact.
