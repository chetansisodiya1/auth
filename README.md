# Chetqn Auth

One account and a central sign-in for trusted @chetqn apps. The React UI manages sign-in, profile, security settings and the admin panel. Spring Boot handles accounts, email verification, social login, OpenID Connect and application registration. MySQL stores accounts, sessions, authorization requests and the managed application registry.

## Run locally

[Hinglish startup instructions](docs/GUIDE-HINGLISH.md#intellij-se-khud-start-karna) · [IntelliJ database setup](docs/GUIDE-HINGLISH.md#intellij-mein-mysql-connect-karo) · [Connection troubleshooting](docs/GUIDE-HINGLISH.md#test-connection-fail-ho-to)

From this directory, with JDK 25, Node.js 24 or 26, npm, OpenSSL, curl and Docker Compose v2 installed, run

```sh
./scripts/dev.sh
```

Start Docker Desktop first on macOS. The first run generates development keys, installs missing Node dependencies, builds with the Maven wrapper and starts the services below.

| Service | Local address |
| --- | --- |
| Chetqn Auth | [localhost:5173](http://localhost:5173) |
| Admin panel | [localhost:5173/admin](http://localhost:5173/admin) after admin activation |
| Test inbox | [127.0.0.1:8025](http://127.0.0.1:8025) |
| Backend health | [127.0.0.1:8080/actuator/health](http://127.0.0.1:8080/actuator/health) |
| MySQL and local SMTP | `127.0.0.1:3307` and `127.0.0.1:1025` |

### Activate the first admin

Chetqn Auth has two roles. Everyone starts as `USER`. Every `ADMIN` has the same permissions. Access is attached to the account ID in MySQL, independent of email address or sign-in method.

For a new database with no admin yet, follow these steps.

1. Sign in, open **Security**, set up an authenticator, store the recovery codes privately and copy your Account ID.
2. Run `./scripts/admin.sh` on the local server. Enter the Account ID. Keep the ten-minute, single-use key private.
3. Refresh **Security** and choose **Activate admin access**. Enter the key and a fresh authenticator code.
4. Open **Admin panel**. Activation unlocks it for 15 minutes. Use a fresh authenticator code on later visits. **Lock** ends this access sooner.

Once an admin exists, the script closes. An admin can [grant or remove admin access](docs/LOCAL.md#give-another-account-admin-access) in **Admin → Users**. Grant access only to trusted people. They can remove your access too.

Upgrading a V4 database preserves accounts and gives all existing administrators the same role. Sign in again after upgrading. See [existing database privileges](docs/DEPLOYMENT.md#upgrade-an-existing-database) before upgrading a restricted MySQL account.

### Register an application

Open **Admin → Applications → Register application** and add the application name, website URL, exact callback URL, optional square logo and scopes. The server generates the Client ID and Client Secret. The secret is shown only once, so save it in the application's private server configuration. Configure the app with the issuer `http://localhost:5173`, its Client ID and secret, and the same callback URL. Rotating the secret or disabling the application immediately invalidates old credentials and pending sign-in requests.

Direct sign-in ends at the account dashboard. Email works locally through Mailpit. To send real emails, add your Gmail address and 16-character Google App Password to `.local/mail.env` as described in [Local development](docs/LOCAL.md#email-delivery). Google and GitHub need their own credentials. See [Local development](docs/LOCAL.md) for callback URLs, optional sample apps, existing MySQL setup, restarts and troubleshooting.

To [use Google and GitHub with one account](docs/LOCAL.md#use-google-and-github-with-one-account), sign in with the original method, then open **Security → Connected accounts**. Verify the new provider and confirm the link. Matching email addresses alone never grant access to an existing account.

## Verify

Install the browser binaries once after the first local startup. Run the isolated suite from the project root.

```sh
(cd frontend && npx playwright install chromium --only-shell && npx playwright install webkit)
./scripts/check.sh
```

The default `./scripts/check.sh` runs Java unit tests and MySQL integration tests in a disposable Testcontainers database, then frontend lint, unit tests, TypeScript, a production build and fixture-based browser tests. `./scripts/check.sh --live` adds Chromium and WebKit against the running backend, Mailpit and sample apps. Use a disposable development database with Gmail disabled for this mode. Register the Notes and Links callbacks from the admin panel and start the samples as described in [Local development](docs/LOCAL.md#optional-sample-apps) before running it. The live suite creates test accounts in the local development database. Provider integration tests use loopback Google and GitHub fixtures. Live provider verification requires real registrations.

## Project guide

[Hinglish walkthrough](docs/GUIDE-HINGLISH.md) covers the project folders, scripts, private files, IDE panels, Docker, MySQL Workbench, admin setup, deployment and both dashboards. Use `./scripts/view-local.sh` for a read-only report on the running local database. The output includes names and emails.

| Location | Purpose |
| --- | --- |
| [server](server/) | Java 25, Spring Boot 4.2, Spring Security 7.2, Spring Session JDBC, Flyway and MySQL |
| [frontend](frontend/README.md) | React 19, TypeScript, Vite, Tailwind and shadcn/ui |
| [frontend/API.md](frontend/API.md) | Session, CSRF, account JSON API and redirect contract |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Login lifecycle, admin security, persistence and app integration |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | HTTPS, Compose, trusted clients, secret handling, backups and recovery |

Use `Ctrl+C` or run `./scripts/dev.sh --stop` from a second terminal to stop the local processes. MySQL and Mailpit remain available until you stop the local Compose project. Keep `.local/` private. Losing the master key prevents recovery of enrolled authenticators.
