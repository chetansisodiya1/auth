# Local development

Run commands from `My-Oauth/` on macOS or Linux. Install JDK 25, Node.js 24 or 26, npm, Bash, curl, OpenSSL and Docker with Compose v2. Docker Desktop must be running. The Maven wrapper downloads Maven 3.9.16 and verifies its checksum.

## Start and stop

```sh
./scripts/dev.sh
```

The launcher runs [init-local.sh](../scripts/init-local.sh), waits for the local services, builds Spring Boot and starts Vite with the real API. The dev server runs a copy of the JAR in `.local/` so a separate Maven verification can rebuild `server/target/` safely.

Use **http://localhost:5173** consistently as the browser origin. Vite routes requests to `http://127.0.0.1:8080`. Register application callback URLs with the exact host, port and path. If you test a second application, keep it on a different host such as `127.0.0.1` so the central cookie stays at the issuer and cross-origin SSO can be verified.

Stop the launcher with `Ctrl+C` or run `./scripts/dev.sh --stop` from another terminal. To stop MySQL and Mailpit while retaining the database volume, run

```sh
docker compose --env-file .local/dev.env -f compose.local.yaml stop
```

Run `./scripts/dev.sh` again to resume. Changes to Java or private environment files need a restart. Vite reloads React changes automatically. Run `npm ci` in the relevant Node project after lockfile changes.

## Admin panel and applications

Chetqn Auth uses `USER` and `ADMIN`. New accounts always start as `USER`. The first login has no special privileges. If an admin already exists, sign in with that account or ask them to grant access.

### First admin on an empty installation

1. Sign in, open **Security**, set up an authenticator, save the recovery codes and copy the **Account ID**.
2. Run `./scripts/admin.sh` from the project root and enter the Account ID. For an external development database use `./scripts/admin.sh --external-db`. The key expires after ten minutes. Keep the terminal private.
3. Refresh **Security** and choose **Activate admin access**. Enter the key and a fresh authenticator code. If your last sign-in was over 15 minutes ago, sign in again.
4. Activation opens the **Admin panel**. On later visits, unlock it with a new authenticator code. Access lasts 15 minutes. **Lock** closes the panel while keeping the account signed in.

On the first start after the V5 update, existing administrators retain their accounts as `ADMIN` and need to sign in again. Unused setup keys from the previous release expire. The script refuses new setup keys as long as an admin exists.

### Give another account admin access

1. Ask the other user to sign in and finish **Security → Authenticator app → Set up**. They should save their own recovery codes.
2. As an admin, open **Admin panel → Users**, find that person and open **Manage access**. If the page still shows the authenticator as off, select **Check again**.
3. Select **Grant admin access** and confirm with a fresh code from your own authenticator. The other user must sign in again to see **Admin panel**.

All admins have the same permissions. They can grant admin access and remove another admin’s access, including yours. An admin cannot demote or block themselves. To block another admin, first select **Remove admin access**, then **Block account**. Every admin request checks the account and unlock status on the server.

### Register an application

Register applications from **Admin → Applications → Register application**:

| Field | Notes |
| --- | --- |
| Application name | Shown on the sign-in screen, up to 64 characters |
| Website URL | Exact HTTPS address; HTTP is accepted only on a local HTTP origin |
| Callback URL | Exact registered redirect URI, including port and path |
| Logo | Optional square JPG, PNG or WebP, stored as a 256 × 256 JPEG |
| Scopes | `openid` is required; add `profile` and `email` as needed |

The server generates the Client ID and Client Secret. The secret is displayed once; copy it into the application's private server configuration. Editing the callback or scopes, rotating the secret or disabling the application invalidates pending sign-in requests and existing grants for that application. No `clients.properties` file or server restart is involved.

## Email delivery

Verification codes and password resets use the [HTML and plain text templates](../server/src/main/resources/templates/), with an embedded [CA monogram](../server/src/main/resources/mail/ca.png). The sign-up code is a six-character string, including any leading zeros. The default expiry is 10 minutes. Resending replaces the code and refreshes the displayed expiry. Password reset links are single-use and expire after 15 minutes.

By default, email goes to [Mailpit](http://127.0.0.1:8025). For real email through Gmail, follow these steps.

1. Enable 2-Step Verification on the Google account, then create a 16-character **App Password** (Google Account → Security → App passwords).
2. Edit the private [`.local/mail.env`](../.local/mail.env) file created on first run. Keep permissions at `600`.

```dotenv
GMAIL_ADDRESS='you@gmail.com'
GMAIL_APP_PASSWORD='the 16-character app password'
```

3. Restart `./scripts/dev.sh`. When both values are present, the launcher validates them and switches SMTP to `smtp.gmail.com:587` with STARTTLS. Leave both blank to keep using Mailpit.

The app password is read only by the backend launcher. Never place it in `frontend/`, `.env.example`, source control, chat or support logs.

## Local secrets and data

See the Hinglish guide for [IntelliJ setup and read-only queries](GUIDE-HINGLISH.md#intellij-mein-mysql-connect-karo) and [connection errors](GUIDE-HINGLISH.md#test-connection-fail-ho-to).

The first run creates `.local/dev.env` and `.local/signing.pem` with restricted permissions. The environment file holds the database settings, random master key, signing-key path, origin and optional sample client credentials. Keep both files together and out of source control. The signing-key URI uses an absolute path. Update it if you move the project. The launcher sources this file as Bash, so only use trusted values.

MySQL 9.7 runs inside the `chetqn-auth-local` Compose project on loopback port **3307**. Existing MySQL on 3306 is left alone. The database is `chetqn_auth`, and the app connects as `chetqn_user`. The persistent volume retains existing database credentials on subsequent starts. Changing the password in the environment file alone will not rotate a MySQL user's password.

Mailpit accepts SMTP on port 1025. Read verification codes and reset links at [the local inbox](http://127.0.0.1:8025). This inbox is shared by local tests and has no login. Use test data. Keep the ports private.

### Optional existing MySQL instance

Use a separate schema and a dedicated user on a loopback MySQL server. Run `./scripts/init-local.sh` once and keep the generated environment file private. For a fresh database an administrator can use the following SQL in a secure MySQL session. Choose a new unique password, and use the same value in `.local/dev.env`. Adjust the account host if your server matches loopback differently.

```sql
CREATE DATABASE chetqn_auth CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
CREATE USER 'chetqn_user'@'127.0.0.1' IDENTIFIED BY '<unique random password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON `chetqn\_auth`.* TO 'chetqn_user'@'127.0.0.1';
-- The V5 table rename requires a grant limited to its historical source name.
GRANT CREATE, DROP ON chetqn_auth.owner_setup TO 'chetqn_user'@'127.0.0.1';
```

Set `DB_PORT=3306`, `DB_NAME`, `DB_USER` and `DB_PASSWORD` in `.local/dev.env`. Keep the other entries. If switching from the bundled database, first stop the local Compose services and save the original environment file privately. Use the external flag on every start with this configuration.

```sh
./scripts/dev.sh --external-db
```

This starts only Mailpit through Compose. For an existing restricted V4 database, review [V5 permissions](DEPLOYMENT.md#upgrade-an-existing-database) before upgrading. Flyway creates the application tables on the selected MySQL instance. Use an empty dedicated schema. The local JDBC profile enables public key retrieval for loopback development. Use the production TLS settings for remote connections.

## Google and GitHub

Use separate registrations for development and production. Register a **Web application** in Google Cloud and an **OAuth App** in GitHub. Allow test users as necessary in Google's consent settings.

| Provider | Local callback | Requested scopes |
| --- | --- | --- |
| Google | `http://localhost:5173/login/oauth2/code/google` | `openid profile email` |
| GitHub | `http://localhost:5173/login/oauth2/code/github` | `read:user user:email` |

Create a private `.local/providers.env` and fill only the providers you want to enable. Use shell-safe quoting. Never use a `VITE_` prefix or put credentials under `frontend/`.

```sh
umask 077
touch .local/providers.env
chmod 600 .local/providers.env
```

```dotenv
GOOGLE_CLIENT_ID=''
GOOGLE_CLIENT_SECRET=''
GITHUB_CLIENT_ID=''
GITHUB_CLIENT_SECRET=''
```

Restart the launcher. Both fields for each provider must be filled together. Empty pairs keep the corresponding provider disabled. A disabled button click shows an explanatory message and allows email sign-in.

### Use Google and GitHub with one account

If a sign-in says the email already has an account, use the original sign-in method first. For an account created through Google, follow these steps.

1. [Sign in with Google](http://localhost:5173/sign-in) and complete two-step verification if enabled.
2. Open [Security](http://localhost:5173/security) → **Connected accounts** and select **Link GitHub**. If your last login was more than 15 minutes ago, sign out and sign back in first.
3. Authorize the GitHub account whose verified primary email matches your Chetqn email. Private GitHub email addresses work with the `user:email` scope.
4. Review the provider and email. Select **Confirm link** to enable GitHub sign-in and end your other Chetqn sessions. **Cancel** leaves the account unchanged.
5. Sign out, then use **Continue with GitHub**. The same profile and any existing two-step verification apply.

To add Google to an existing account, follow the same steps with **Link Google**. A different verified email or a provider identity already linked to an account cannot replace an existing sign-in method. No manual database edits or new credentials are needed. This feature uses the Spring Boot backend and is unavailable in the standalone Vite demo.

## Run components separately

Start the supporting services before the application processes.

```sh
./scripts/init-local.sh
docker compose --env-file .local/dev.env -f compose.local.yaml up -d --wait
```

In the backend terminal, load the private variables in a subshell. Keep them out of the frontend shell.

```sh
(
  set -a
  source .local/dev.env
  if [ -f .local/providers.env ]; then source .local/providers.env; fi
  set +a
  unset MYSQL_ROOT_PASSWORD
  cd server
  ./mvnw spring-boot:run
)
```

Run Vite in a second terminal. Running `npm run dev` without `AUTH_API_TARGET` enables the existing in-memory demo.

```sh
cd frontend
npm ci
AUTH_API_TARGET=http://127.0.0.1:8080 npm run dev -- --host localhost --port 5173 --strictPort
```

### Optional sample apps

The loopback samples in [`samples/`](../samples/apps.mjs) exercise real browser redirects. First register both applications from the admin panel with these exact callbacks:

| Application | Website and callback |
| --- | --- |
| Notes | `http://127.0.0.1:9101` and `http://127.0.0.1:9101/callback` |
| Links | `http://127.0.0.1:9102` and `http://127.0.0.1:9102/callback` |

Copy each generated Client ID and one-time Client Secret into `.local/dev.env`, replacing any existing sample values:

```dotenv
NOTES_CLIENT_ID='ca_...'
NOTES_SECRET='...'
LINKS_CLIENT_ID='ca_...'
LINKS_SECRET='...'
```

Then start both samples in a third terminal after [discovery](http://localhost:5173/.well-known/openid-configuration) responds:

```sh
(
  set -a
  source .local/dev.env
  set +a
  cd samples
  npm ci
  npm start
)
```

The samples keep their own sessions in memory and are for development only. The default launcher does not start them.

## Troubleshooting

- **Port in use**. Stop the process that owns the development port. The launcher's strict Vite port prevents a silent issuer change. If only 3307 is busy, set `DB_PORT` to a free port before starting the bundled database.
- **A Demo button appears**. The frontend started without the real API proxy. Use the root launcher or set `AUTH_API_TARGET` explicitly.
- **No code in Mailpit**. Confirm SMTP port 1025 and Mailpit are reachable, then use Resend after 30 seconds. The API does not expose reset tokens or verification codes.
- **Stale sign-in or expired flow**. Return to the requesting app and start login again in the same browser. App requests and second-factor challenges expire after ten minutes.
- **Testcontainers on macOS**. Use `./scripts/check.sh`. It selects the Docker Desktop user socket when the system socket is absent.
- **Flyway version warning**. The MySQL 9.7 migrations and repeat startups have passed the integration checks here. This Flyway release reports official verification through MySQL 9.4. Retest migrations and restore procedures on upgrades.
