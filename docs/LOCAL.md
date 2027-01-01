# Run Chetqn Auth on your computer

Use this guide for the full app on macOS or Linux. For a quick look at the pages without a database, use the [frontend demo](../frontend/README.md#run-the-standalone-ui-demo).

[Start](#start-and-stop) · [Email](#email-delivery) · [Google and GitHub](#google-and-github) · [Admin](#admin-panel-and-applications) · [MySQL](#local-secrets-and-data) · [Tests](#run-the-checks) · [Help](#troubleshooting)

## Start and stop

Install JDK 25, Node.js 24 or 26, npm, Bash, curl, OpenSSL and Docker with Compose v2. On a Mac, start Docker Desktop. Use the terminal in the project root, where you can see `scripts/`, `server/` and `frontend/`.

```sh
java -version
node -v
npm -v
docker compose version
docker info > /dev/null
```

Use the same project folder for daily work. Two copies on the same computer can share the same Docker database. Before you move the project, back up the original database passwords, master key and signing key.

```sh
./scripts/dev.sh
```

The first run downloads Maven through the included wrapper, installs missing frontend packages and builds Spring Boot. It also creates your private local files. Wait for `Sign in at http://localhost:5173`. The first build can take a few minutes.

| Service | Where to find it | How to check it |
| --- | --- | --- |
| React and Vite | [localhost:5173](http://localhost:5173/sign-in) | The sign-in page opens without a **Demo** button. |
| Spring Boot | [127.0.0.1:8080](http://127.0.0.1:8080/actuator/health) | The health response says `UP`. |
| MySQL | `127.0.0.1:3307` | The container shows `healthy`. |
| Mailpit (both Gmail settings blank) | [127.0.0.1:8025](http://127.0.0.1:8025) | The inbox opens. Mail arrives on SMTP port `1025`. |

Always use `http://localhost:5173` in the browser. Switching between `localhost` and `127.0.0.1` changes the cookie host and can interrupt sign-in.

- **Stop the app.** Press **Ctrl+C** in its terminal or run `./scripts/dev.sh --stop` in a second terminal. Running Docker services stay available.
- **Restart the app.** Run `./scripts/dev.sh` again after changing Java code or private settings. Vite picks up most React changes as you edit.
- **Update packages.** If the frontend lockfile changed, stop the app and run `(cd frontend && npm ci)`.

To check or stop the remaining containers while keeping the database volume, use the local Compose file.

```sh
docker compose --env-file .local/dev.env -f compose.local.yaml ps
docker compose --env-file .local/dev.env -f compose.local.yaml stop
```

## Email delivery

### Try sign-up with Mailpit

Mailpit is a test inbox on your computer. It catches outgoing messages. Anyone with access to the inbox can read the codes, so use test accounts and keep the ports local.

1. Open [Create an account](http://localhost:5173/sign-up). Enter a name, a test email such as `alex@example.com` and a password of 12–128 characters.
2. Find the message in [Mailpit](http://127.0.0.1:8025). Enter all six digits, including any leading zero.
3. Check that the dashboard opens. To test a password reset, sign out and choose **Continue with email → Forgot password?**

An email code lasts 10 minutes. You can request a new one after 30 seconds. Use the newest code. A reset link works once and lasts 15 minutes. The reset request shows the same message for known and unknown addresses.

### Send real mail with Gmail

Enable **2-Step Verification** in your Google Account and create an [App Password](https://myaccount.google.com/apppasswords) if your account supports it. Stop the launcher. Open `.local/mail.env` in a private editor and fill in both values.

```dotenv
GMAIL_ADDRESS=''
GMAIL_APP_PASSWORD=''
```

Put the address and the 16-character app password inside the quotes. Use the app password, never your normal Google password. Restart the launcher. It should print `Mail delivery set to Gmail with mandatory STARTTLS.` The server now uses `smtp.gmail.com` on port `587`. Check the recipient's inbox.

With Gmail configured, the launcher skips the Mailpit download and stops this project's test inbox if it is still running. If either Gmail setting is missing or malformed, startup stops with a configuration error.

To return to Mailpit, clear both values and restart. Google sign-in has its own settings below.

## Google and GitHub

Email works on its own. To enable a social sign-in button, create a separate registration for local development in the provider's developer console.

| Provider | Registration type | Exact local callback | Access requested |
| --- | --- | --- | --- |
| Google | Web application | `http://localhost:5173/login/oauth2/code/google` | `openid profile email` |
| GitHub | OAuth App | `http://localhost:5173/login/oauth2/code/github` | `read:user user:email` |

Use `http://localhost:5173` as the local site address. Add Google test users if the consent screen is in testing mode.

After the first run, create the private settings file if needed.

```sh
(umask 077 && touch .local/providers.env)
chmod 600 .local/providers.env
```

Open `.local/providers.env` in an editor. Fill in the ID and secret for each provider you want to use. Leave both entries empty for any provider you want to skip.

```dotenv
GOOGLE_CLIENT_ID=''
GOOGLE_CLIENT_SECRET=''
GITHUB_CLIENT_ID=''
GITHUB_CLIENT_SECRET=''
```

Restart `./scripts/dev.sh`. Sign in with the provider, complete any second step and check your profile. Keep these values on the server. Never put them in `frontend/` or in a variable that starts with `VITE_`.

### Use Google and GitHub with one account

If the email already belongs to an account, sign in with the original method first. This proves you can access that account.

1. Open **Security → Connected accounts**. If you signed in more than 15 minutes ago, sign out and sign back in.
2. Choose **Link GitHub** or **Link Google**. Use the same verified email. GitHub must mark it as your verified primary email. It can be private.
3. Review the email and provider. **Confirm link** keeps this session and signs you out of other Chetqn Auth sessions. **Cancel** leaves the account unchanged.
4. Sign out and test the new method. You should see the same profile and account ID.

## Admin panel and applications

### First admin on an empty installation

The first person to register gets the `USER` role. To create the first admin, you need access to the server and to the account you want to activate.

1. Sign in and open **Security → Authenticator app → Set up**. Scan the QR code, enter the current code and save all eight recovery codes privately.
2. Copy your **Account ID** from **Security**. Open a second terminal in the project root and run `./scripts/admin.sh`. Use `./scripts/admin.sh --external-db` only if you chose the external database setup below.
3. Enter the ID at the prompt. The script gives you a one-time setup key. Keep it private. It expires in 10 minutes.
4. Refresh **Security** and select **Activate admin access**. Enter the key and a fresh authenticator code. Wait for the next code if you just used one. Sign in again if your login is over 15 minutes old.
5. Open **Admin panel**. It stays unlocked for 15 minutes. **Lock** closes admin access while keeping you signed in.

The script stops issuing keys once an admin exists. For a live server, use the [production procedure](DEPLOYMENT.md#activate-the-first-admin-and-register-apps).

### Give another account admin access

Ask the person to sign in and set up their own authenticator. Open **Admin panel → Users**, find their account and open **Manage access**. Select **Check again** if the page still shows their authenticator as off. Select **Grant admin access** and enter a fresh code from your own authenticator. They must sign in again.

All admins have the same permissions. Another admin can remove your access. You cannot remove your own role or block yourself. To block another admin, first use **Remove admin access**.

### Register an application

Open **Admin panel → Applications → Register application**. Only register apps you trust. They can receive the approved account details without a separate consent screen.

| Field | Example for a local app | What it means |
| --- | --- | --- |
| Application name | `My Blog` | Name shown to the user, up to 64 characters |
| Website URL | `http://127.0.0.1:4000` | Your app's home page |
| Callback URL | `http://127.0.0.1:4000/auth/callback` | Backend route that receives the sign-in result |
| Logo | Optional | JPG, PNG or WebP. The editor crops it to a square. |
| Scopes | `openid profile` | Always include `openid`. Add `profile` for the name and `email` for the verified email. |

Replace the example addresses with your app's URLs. During local testing, keep Chetqn Auth at `localhost` and run your other site at `127.0.0.1`. Different ports on the same host can share cookies. Local HTTP is allowed only for loopback addresses on a local HTTP setup. Use HTTPS in production.

Confirm with your authenticator. Save the client ID and secret in the app's private backend settings. The panel shows the secret only once. Follow [Integrating a trusted app](ARCHITECTURE.md#integrating-a-trusted-app) to finish the connection. Changing a callback or scope, changing the app status or rotating its secret clears pending requests and saved grants for that app. Update the app's own secret when you rotate it.

## Local secrets and data

On the first run, the launcher creates the local database settings, signing key and an empty mail configuration. It loads the `.env` files as shell commands. Only use files and values you trust. Never share a screenshot of these files.

| File | What to keep |
| --- | --- |
| `.local/dev.env` | Database settings, master key, signing key path and local issuer URL |
| `.local/signing.pem` | Private key used to sign tokens |
| `.local/mail.env` | Optional Gmail settings |
| `.local/providers.env` | Optional Google and GitHub credentials |

**Moving the project or cloning it again?** If you want to keep using the same database, restore the original `dev.env` and `signing.pem` in `.local/` before starting. Update the full `AUTH_SIGNING_KEY` path in `.local/dev.env` to point to the restored file. Keep the `file:` prefix. Restore any mail and provider files you use.

The master key protects authenticator secrets. Store an encrypted copy of the original files separately from your database backup. Moving to a new computer also requires a copy of the database if you want to keep the accounts.

### View MySQL

The default setup uses MySQL 9.7 in Docker. The server listens on port `3306` inside the container. Docker exposes it on `127.0.0.1:3307` on your computer. The volume `chetqn-auth-local_dev-db` holds the database. Removing this volume can erase the accounts.

For a read-only report, run `./scripts/view-local.sh` while the bundled MySQL container is running. The report includes names and email addresses. Keep the output private.

In IntelliJ or MySQL Workbench, use host `127.0.0.1`, port `3307`, database `chetqn_auth` and user `chetqn_user`. Copy only the value of `DB_PASSWORD` from `.local/dev.env` into the password field. Use the actual `DB_PORT` if you changed it.

```sql
SELECT DATABASE(), VERSION();
SHOW TABLES;
SELECT account_role, COUNT(*) AS accounts
FROM users
GROUP BY account_role;
```

The Hinglish guide has [IntelliJ steps](GUIDE-HINGLISH.md#intellij-mein-mysql-connect-karo) and [connection fixes](GUIDE-HINGLISH.md#test-connection-fail-ho-to).

### Optional existing MySQL instance

Skip this section if you use Docker for MySQL. To use a MySQL server already running on your computer, choose a new database just for Chetqn Auth. Stop the launcher and the [local containers](#start-and-stop). Save a private copy of the current settings before switching.

Run `./scripts/init-local.sh` if you have no settings yet. Ask a database administrator to run the following statements for a **new** database. Replace the password placeholder with a unique random password in a private MySQL session. Match the user host to your local setup.

```sql
CREATE DATABASE chetqn_auth CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
CREATE USER 'chetqn_user'@'127.0.0.1' IDENTIFIED BY '<unique random password>';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON `chetqn\_auth`.* TO 'chetqn_user'@'127.0.0.1';
GRANT CREATE, DROP ON chetqn_auth.owner_setup TO 'chetqn_user'@'127.0.0.1';
```

The last grant allows the V5 migration to rename a table. For an existing installation, read [Upgrade an existing database](DEPLOYMENT.md#upgrade-an-existing-database) first.

Set `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASSWORD` in `.local/dev.env` to match. Port `3306` is common. Keep the other values. Use this command each time you start with those settings.

```sh
./scripts/dev.sh --external-db
```

With an external database, the launcher starts only Mailpit when both Gmail settings are blank. With Gmail configured, it starts no containers. Spring Boot applies migrations to the database you selected. For this mode, the admin script also needs the `mysql` command on your computer.

## Run components separately

Use this option to run Java and React in separate terminals. Stop any running launcher first. These commands use the bundled database and Mailpit.

```sh
./scripts/init-local.sh
docker compose --env-file .local/dev.env -f compose.local.yaml up -d --wait
```

Start the backend in Bash or zsh. The parentheses keep the private variables in this process.

```sh
(
  set -a
  source .local/dev.env
  if [ -f .local/providers.env ]; then
    source .local/providers.env
  fi
  set +a
  unset MYSQL_ROOT_PASSWORD
  cd server
  ./mvnw spring-boot:run
)
```

In a second terminal, start Vite from the project root.

```sh
cd frontend
npm ci
AUTH_API_TARGET=http://127.0.0.1:8080 npm run dev -- --host localhost --port 5173 --strictPort
```

The launcher handles the Gmail settings in `.local/mail.env`. Use `./scripts/dev.sh` if you need that setup.

## Run the checks

Start Docker. For a fresh clone, install the frontend dependencies and the two test browsers first.

```sh
(cd frontend && npm ci && npx playwright install chromium --only-shell && npx playwright install webkit)
./scripts/check.sh
```

The standard checks start their own MySQL container. They check the Java services, migrations, login flows and app permissions. Next, the script runs lint, frontend unit tests, a production build and Playwright tests on port `5197`. The browser tests use a demo or mocked responses. Provider tests use local test servers. Use your real provider registration to check the final Google or GitHub login.

### Live browser tests

Live tests create accounts in the running database. Use a disposable installation with Mailpit and no real email credentials. Never point these tests at a database you use for real accounts.

To test sign-up, email verification, password reset and sign-in without a connected app, start the disposable installation on `http://localhost:5173`. Keep Mailpit on port `8025`. In a second terminal, run this from the project root.

```sh
(cd frontend && npm run test:live -- --grep 'password reset revokes')
```

The full `./scripts/check.sh --live` and `npm run test:live` commands also run two tests that expect external apps named Notes and Links on `127.0.0.1:9101` and `127.0.0.1:9102`. Those apps are not included. The [live test file](../frontend/tests/backend.live.ts) defines the routes, buttons and redirects it expects. Skip the full live suite unless you provide and register compatible apps.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| The site does not open | Start Docker, run `./scripts/dev.sh` and wait for the sign-in message. Check [backend health](http://127.0.0.1:8080/actuator/health). |
| A port is busy | Check which app owns the port. If only `3307` is busy, set a free `DB_PORT` in `.local/dev.env` and restart. Keep Vite on `5173`. |
| A **Demo** button appears | Start the root launcher or set `AUTH_API_TARGET` in the frontend terminal. |
| Mailpit is empty | Check whether Gmail is active. Check the inbox address, wait 30 seconds and request a new code. |
| A social button says the provider is unavailable | Check the provider ID and secret together. Restart the launcher. |
| The provider rejects the callback | Compare the registered URL with the table above, including the host, port and path. |
| The sign-in request expired | Start again from the app that sent you here. Use the same browser. |
| MySQL rejects the password | Confirm the port and the original password. Editing the file alone does not update an existing MySQL user. |
| Docker works but the Java tests cannot connect | On macOS, run `./scripts/check.sh`. It checks Docker Desktop's user socket. |
| Flyway warns about MySQL 9.7 | The database version is newer than the version verified by this Flyway release. Check the migration results and test upgrades on a restored copy first. |
