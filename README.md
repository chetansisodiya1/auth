# Chetqn Auth

Chetqn Auth lets people use one account across your apps. They can sign in with email, Google or GitHub, manage their profile and turn on two-step verification.

For example, someone who signs in to your blog can open your calendar in the same browser without entering their password again. Each app gets its own session and decides what that person can do. This is **single sign-on (SSO)**.

[Run locally](#run-locally) · [First admin](#activate-the-first-admin) · [Connect an app](#register-an-application) · [Deploy](docs/DEPLOYMENT.md) · [Hinglish guide](docs/GUIDE-HINGLISH.md)

## Run locally

You can try email sign-in without a domain, a real inbox or any Google or GitHub keys.

**Already using this project?** Start in your usual folder. If you cloned the code again on the same computer, [restore your local settings and keys](docs/LOCAL.md#local-secrets-and-data) before you start. Docker can still have your earlier database.

1. Install JDK 25, Node.js 24 or 26 with npm, Bash, curl, OpenSSL and Docker with Compose v2.
2. Start Docker. Open a terminal in the folder that contains `frontend/`, `server/` and `scripts/`.
3. Run the launcher and leave the terminal open.

```sh
./scripts/dev.sh
```

The first run creates local keys, starts MySQL, installs frontend packages and builds the Java server. The launcher starts Mailpit only when both Gmail settings are blank. Wait for `Sign in at http://localhost:5173`.

### Try your first sign-in

1. Open [Sign in](http://localhost:5173/sign-in) and select **Create an account**.
2. Enter a name, a test address such as `alex@example.com` and a unique test password of 12–128 characters. If you set up real email delivery, use an address you control.
3. Open [Mailpit](http://127.0.0.1:8025), the local test inbox. Enter the six-digit code on the verification page. If you configured Gmail, check the recipient's real inbox instead.
4. The [dashboard](http://localhost:5173/dashboard) shows your profile. Open [Security](http://localhost:5173/security) to manage sign-in methods and two-step verification.

Press **Ctrl+C** to stop React and Spring Boot. Running Docker services stay available. See [start and stop](docs/LOCAL.md#start-and-stop) for the other commands.

> Keep `.local/` private. Back up the keys separately from the database. A Git clone includes the code and database setup scripts. It does not include your users, provider credentials or signing keys.

## Activate the first admin

Every account starts as `USER`. An operator with access to the server can set up the first `ADMIN` when the database has no admins.

1. In **Security**, set up an authenticator, save the eight recovery codes and copy your **Account ID**.
2. From a second terminal in the project folder, run `./scripts/admin.sh`. Enter that ID and keep the one-time key private.
3. Refresh **Security**. Select **Activate admin access** and enter the key and a fresh authenticator code. The key expires in 10 minutes.
4. Open the [Admin panel](http://localhost:5173/admin) to manage users, apps and sessions and review recent activity. The panel stays unlocked for 15 minutes.

If an admin already exists, use [Admin panel → Users](docs/LOCAL.md#give-another-account-admin-access). All admins have equal access. For a new production database, follow the [production steps](docs/DEPLOYMENT.md#activate-the-first-admin-and-register-apps).

## Register an application

**To use Google or GitHub to sign in**, [configure the provider](docs/LOCAL.md#google-and-github). If you already have an account, [link the other method](docs/LOCAL.md#use-google-and-github-with-one-account) under **Security**.

**To add sign-in to your own website**, open **Admin panel → Applications → Register application**. Enter the website and its exact callback URL. The callback is where your app receives the login result. Save the client secret when it appears. Your app's backend needs it to finish sign-in.

Registration gives your app credentials. Follow the [OpenID Connect guide](docs/ARCHITECTURE.md#integrating-a-trusted-app) to add the sign-in button and callback to your app.

## Verify

Run these commands from the project folder. The first command installs the frontend packages and test browsers. You can skip it if they are already installed.

```sh
(cd frontend && npm ci && npx playwright install chromium --only-shell && npx playwright install webkit)
./scripts/check.sh
```

The checks use a temporary MySQL database and test versions of Google and GitHub. They also test the site in desktop and mobile browsers. They run without your private settings. The optional [live tests](docs/LOCAL.md#live-browser-tests) need extra services and write test accounts.

## Project guide

| I want to… | Start here |
| --- | --- |
| Send real email or turn on social sign-in | [Gmail](docs/LOCAL.md#send-real-mail-with-gmail) · [Google and GitHub](docs/LOCAL.md#google-and-github) |
| View accounts or fix a startup issue | [MySQL](docs/LOCAL.md#view-mysql) · [Troubleshooting](docs/LOCAL.md#troubleshooting) |
| Learn the folders, scripts, database tables and dashboards in Hinglish | [Hinglish walkthrough](docs/GUIDE-HINGLISH.md) |
| Work on the React pages or try the UI demo | [Frontend guide](frontend/README.md) |
| Look up a request, response or error | [Browser API](frontend/API.md) |
| Understand the Java server, security rules and SSO | [Architecture](docs/ARCHITECTURE.md) |
| Run the site over HTTPS, back it up or restore it | [Deployment guide](docs/DEPLOYMENT.md) |

The [React frontend](frontend/) uses TypeScript and Vite. The [Java server](server/) uses Spring Boot, Spring Security and MySQL. [Caddy](Caddyfile) serves the site over HTTPS in production. The GitHub repository can stay private when the website is public.
