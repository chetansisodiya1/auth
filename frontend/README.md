# Chetqn Auth frontend

This folder contains the sign-in pages, account settings and admin panel. The UI uses React 19, TypeScript, Vite, Tailwind CSS and shadcn/ui components.

Choose a starting point.

| Goal | Start here | Where accounts live |
| --- | --- | --- |
| Use email, a configured provider or the admin panel | [Full app](#run-with-the-backend) | MySQL |
| Work on the layout or try a form | [UI demo](#run-the-standalone-ui-demo) | Vite process memory |
| Look up routes, fields and errors | [API reference](API.md) | See the session contract |

## Run with the backend

Start Docker. From the **project root**, run the launcher.

```sh
./scripts/dev.sh
```

Open [Sign in](http://localhost:5173/sign-in). The launcher sets the API address for Vite. Email goes to [Mailpit](http://127.0.0.1:8025) unless you set up Gmail. The [local guide](../docs/LOCAL.md) covers system requirements, provider setup and admin access.

### Connect Spring Boot manually

If you already run Spring Boot on `127.0.0.1:8080`, set the following in `frontend/.env.local` and restart Vite.

```dotenv
AUTH_API_TARGET=http://127.0.0.1:8080
```

Use `http://localhost:5173` in the browser. Vite forwards `/api`, `/oauth2`, `/login/oauth2`, `/.well-known` and `/userinfo` to Spring Boot. Google and GitHub callbacks must use the browser address. Keep passwords, provider keys and app secrets out of the frontend.

## Run the standalone UI demo

Use Node.js 24 or 26 with npm. Stop the full app first if it uses port `5173`. Run these commands **inside this folder**. The empty value overrides any API address set for local development.

```sh
npm ci
AUTH_API_TARGET= npm run dev
```

Open the URL Vite prints. The **Demo** button at the top of the page tells you that you are using test data.

- **Social sign-in.** Select Google or GitHub, then **Use demo code → Verify and sign in**. The demo simulates the provider.
- **Email sign-in.** Select **Demo → Use demo account**. Vite fills in the test account details. Select **Sign in**, then **Use demo code → Verify and sign in**.
- **New account.** Choose **Create an account**. Enter test data and use the code shown under the form. **Forgot password?** gives you a local reset link.
- **Connected app layout.** Open `/sign-in/notes`. This preview shows how an app name looks during sign-in. Success takes you back to the demo dashboard.

Use made-up data. The demo sends no email. A page refresh keeps the session. Restarting Vite clears the accounts. For provider linking, real app redirects or admin access, run the full app.

## Pages

| Address | What the user can do |
| --- | --- |
| `/` or `/sign-in` | Choose a sign-in method. |
| `/sign-in/email` | Enter an email and password. |
| `/sign-up` and `/verify-email` | Create an account and confirm the email code. |
| `/forgot-password` and `/reset-password?token=…` | Request a reset link and use it to choose a password. |
| `/two-step-verification` | Finish a pending login with an authenticator or recovery code. |
| `/dashboard` | Edit the name or photo and see the current sign-in. |
| `/security` | Manage passwords, connected accounts, two-step verification and sessions. |
| `/admin` | Unlock the admin panel and view the overview. |
| `/admin/users` and `/admin/users/:id` | Find an account and manage its access. |
| `/admin/applications` and `/admin/applications/new` | Review or register an app. |
| `/admin/applications/:id` and `/admin/applications/:id/edit` | Inspect or update one app. |
| `/admin/sessions`, `/admin/activity` and `/admin/settings` | Review sessions, events and service settings. |

Verification pages need a pending request. Account pages need a signed-in user. Admin pages need the `ADMIN` role and an unlocked session. See [admin setup](../docs/LOCAL.md#admin-panel-and-applications).

## Find the code

| To change | Open |
| --- | --- |
| Routes, tab titles and session startup | [src/app.tsx](src/app.tsx) |
| Sign-in, registration, verification and reset forms | [src/auth/](src/auth/) |
| Profile, photos, connected accounts and authenticator | [src/account/](src/account/) |
| Admin pages and their data types | [src/admin/](src/admin/) |
| Shared controls and icons | [src/components/](src/components/) |
| Requests, response types and form rules | [API client](src/lib/api.ts), [contracts](src/lib/contracts.ts) and [validation](src/lib/validation.ts) |
| Session changes and redirects | [src/lib/session.ts](src/lib/session.ts) |
| Demo data and Vite routing | [demo/](demo/) and [vite.config.ts](vite.config.ts) |

## Build and check

Run the following commands from `frontend/`. Install the browser binaries once per Playwright version.

```sh
npm ci
npx playwright install chromium --only-shell
npx playwright install webkit
npm run check
```

| Command | What it checks |
| --- | --- |
| `npm run lint` | Code quality with ESLint |
| `npm test` | Unit tests with Vitest |
| `npm run typecheck` | TypeScript types |
| `npm run build` | TypeScript and the production files in `dist/` |
| `npm run test:e2e` | Build and browser tests on port `5197` |
| `npm run check` | Lint, unit tests, build and browser tests |

Playwright runs Chromium on desktop and WebKit with an iPhone screen size. Tests cover navigation, keyboard use, accessibility, sign-in and admin actions. The separate [live tests](../docs/LOCAL.md#live-browser-tests) create accounts and have extra requirements.

Run `npm run preview` after a build to try the built pages locally. It uses the demo when `AUTH_API_TARGET` is empty. Production serves the contents of `dist/` over HTTPS. [Caddy](../Caddyfile) sends API and sign-in requests to Spring Boot before it serves the React page for other routes.
