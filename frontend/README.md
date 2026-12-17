# Chetqn Auth frontend

A responsive sign-in and account interface for @chetqn apps. The ten V3 views use React, TypeScript, Vite, Tailwind CSS, local shadcn/ui components, Lucide and Motion.

## Run with the backend

From `My-Oauth/`, run `./scripts/dev.sh` to launch the real Spring Boot API, MySQL, Mailpit and Vite. Open [Chetqn Auth](http://localhost:5173). The default [Mailpit inbox](http://127.0.0.1:8025) receives verification and password reset messages unless Gmail is configured. [Optional sample apps](../docs/LOCAL.md#optional-sample-apps) need manual registration and a separate start. The [local guide](../docs/LOCAL.md) covers prerequisites and provider configuration.

## Run the standalone UI demo

Use Node.js 24 or 26 and npm. Run these commands from `My-Oauth/frontend` with `AUTH_API_TARGET` unset.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The theme follows the device until you choose light or dark with the top-right toggle. Your choice is saved locally.

### Try the local demo

- Click **Continue with Google** or **Continue with GitHub** to use the sample account. Select **Use demo code** and then **Verify and sign in**.
- For email login, open **Demo** and select **Use demo account**. The demo uses `demo@example.com`, password `Chetqn-demo-2026` and authenticator code `084123`. These are public test values for the in-memory demo only. Never reuse them for a real account.
- Select **Create an account** to try registration with a disposable address and test password. The verification code appears below the form. Use **Forgot password?** for a local reset link.
- In **Security**, a new account can enroll an authenticator using the QR code or setup key. Use a compatible authenticator app and save the eight recovery codes. Each code works once.
- Open `/sign-in/notes` to try the connected-app layout. A successful demo sign-in returns to the dashboard.

Use test data only. The local Vite server simulates providers and email delivery. It keeps accounts in memory, shares them across local browser sessions and clears them when the server restarts. A browser refresh preserves the current session. The demo listens for API requests from the loopback interface only.

## Screens

| URL                       | View                                                   |
| ------------------------- | ------------------------------------------------------ |
| `/` or `/sign-in`         | Provider selection                                     |
| `/sign-in/notes`          | Connected app entry in the local demo                  |
| `/sign-in/email`          | Email and password                                     |
| `/sign-up`                | Create account                                         |
| `/verify-email`           | Verify a pending registration                          |
| `/forgot-password`        | Request a reset link                                   |
| `/reset-password?token=…` | Choose a new password with a reset link                |
| `/two-step-verification`  | Complete a pending authenticator or recovery challenge |
| `/dashboard`              | Account overview, profile editing and last sign-in     |
| `/security`               | Password, authenticator, recovery codes and sessions   |

The real backend also exposes `/admin` to accounts with the `ADMIN` role. An unlocked panel includes Users, Applications, Active sessions, Activity and Settings. See [admin setup](../docs/LOCAL.md#admin-panel-and-applications).

The dashboard and security routes require a session. Verification screens require a pending challenge. Start the corresponding flow to open those screens.

## Connect Spring Boot

The [Spring Boot service](../server/) implements the [HTTP contract](./API.md). The root launcher sets the proxy automatically. For a separately running backend, set the following in `frontend/.env.local` and restart Vite.

```dotenv
AUTH_API_TARGET=http://127.0.0.1:8080
```

Vite proxies `/api`, `/oauth2`, `/login/oauth2`, `/.well-known` and `/userinfo` to that server. Configure provider callback URLs for the origin used by the browser. Keep provider secrets in Spring Boot.

## Build and check

```sh
npm run build
npm run preview
```

The production assets are written to `dist/`. Vite preview serves the local demo unless `AUTH_API_TARGET` is set. The deployed static files need a same-origin API. Route backend paths to Spring Boot before applying the SPA fallback to `index.html`. Serve over HTTPS.

```sh
npx playwright install chromium --only-shell
npx playwright install webkit
npm run check
```

The check runs ESLint, Vitest, TypeScript, a production build and Playwright against a separate preview process on port 5197. The browser suite covers Chromium desktop and emulated iPhone WebKit, plus narrow viewports, keyboard interaction, automated accessibility checks, the admin application flow and mocked API responses. Use `npm test` for unit tests or `npm run test:e2e` for the production browser suite. Run `npm run test:live` from this folder while `./scripts/dev.sh` is active to exercise the local backend, database, inbox and both sample apps in Chromium and mobile WebKit. Live tests create accounts. Use a disposable local database, disable Gmail, then register and start the sample apps as described in [Local development](../docs/LOCAL.md#optional-sample-apps).
