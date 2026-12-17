# How Chetqn Auth works

Chetqn Auth tells a website **who signed in**. The website decides what that person can do. An admin in Chetqn Auth gets no automatic admin rights in another app.

[Sign-in flow](#a-connected-sign-in) · [Connect a website](#integrating-a-trusted-app) · [Link accounts](#link-a-sign-in-method) · [Admin access](#admin-access) · [Code map](#where-the-code-runs) · [Time limits](#storage-and-expiry)

## One account, two kinds of connection

| What you want | Where to start | What happens |
| --- | --- | --- |
| Manage your account | **Sign in → Dashboard** | You can edit your profile or open **Security**. |
| Use another way to sign in to the same account | **Security → Connected accounts** | You prove you control the Google or GitHub account and confirm the link. |
| Use Chetqn Auth on a website you run | **Admin panel → Applications** | You register the website. Its backend can then ask Chetqn Auth to sign people in. |

Google and GitHub are **providers**. They tell Chetqn Auth who signed in. When a website asks Chetqn Auth to confirm a user's identity, the website is a **client** and Chetqn Auth is the **issuer**. Its URL identifies it to the client.

## A connected sign-in

Imagine you run two websites, Blog and Calendar. Both have their own registration and backend. A reader opens Blog for the first time.

1. **Blog starts the request.** The reader clicks **Sign in with Chetqn**. Blog saves a short-lived login request and sends the browser to `/oauth2/authorize`.
2. **Chetqn Auth checks Blog.** It checks the client ID, the return address (callback) and the requested account details. If the reader already has a valid central session in this browser, the flow goes straight to step 4.
3. **The reader signs in.** The page shows Blog's registered name. The reader uses email, Google or GitHub. A new email account needs a verification code. If two-step verification is on, the reader also needs an authenticator or a recovery code.
4. **The browser returns to Blog.** Chetqn Auth sends a short-lived authorization code to Blog's exact callback URL. Blog checks that the response belongs to the request it started.
5. **Blog finishes sign-in.** Its backend exchanges the code for tokens, checks the signed identity token and starts a Blog session. The reader can now use Blog.
6. **The reader opens Calendar.** Calendar starts its own request. While the central session is valid, Chetqn Auth can return a new code without asking the reader to sign in again. Calendar creates its own session.

This is **single sign-on (SSO)**. With a separate host for each site, only Chetqn Auth receives its central session cookie. Blog and Calendar each set their own cookie. A new browser or private window usually needs a fresh sign-in.

**Sign out everywhere** ends the user's Chetqn Auth sessions. Blog and Calendar may keep the reader signed in until their own sessions end. A signed token that an app checks locally can remain valid until it expires.

### How the server remembers the right website

[RequestGuard](../server/src/main/java/me/chetqn/auth/security/RequestGuard.java) checks the request before the server uses a callback. For a guest, [AuthorizationService](../server/src/main/java/me/chetqn/auth/service/AuthorizationService.java) saves the request in MySQL for 10 minutes and ties it to that browser session.

The browser gets a random reference in `/sign-in?flow=…`. React sends it in `X-Auth-Flow` to load the approved app name and logo. After sign-in, `/oauth2/continue?flow=…` uses the reference once. The server checks the saved request again before sending the code. The page cannot choose a different callback.

Two tabs can have different app requests. [ProviderRequests](../server/src/main/java/me/chetqn/auth/security/ProviderRequests.java) keeps up to eight pending Google or GitHub requests per session and remembers which app each one belongs to. Tabs share the signed-in account. Only one email or two-step verification challenge can be active in a browser session at a time.

## Integrating a trusted app

Use a maintained **OpenID Connect (OIDC)** library on your app's backend. OIDC is the sign-in standard that tells the app how to request and check a user's identity. This server supports the authorization code flow for trusted apps that can keep a secret.

### 1. Register the app

In **Admin panel → Applications → Register application**, enter a name, the website URL and an exact callback such as `https://blog.example.com/auth/callback`. The callback must be a route your backend handles. A **scope** tells the server which details the app needs. Choose only the scopes you need.

| Scope | What the app receives |
| --- | --- |
| `openid` | Required. The identity token includes a stable user ID called `sub`. |
| `profile` | The user's display name in `name`. |
| `email` | The email address and `email_verified`. |

Save the client ID and client secret in the app's private server settings. You can view the secret only when you create or replace it. Each app needs its own registration. See [local examples](LOCAL.md#register-an-application) and [production setup](DEPLOYMENT.md#activate-the-first-admin-and-register-apps).

### 2. Configure the OIDC library

Set the issuer explicitly. Use `http://localhost:5173` for the default local setup or the exact HTTPS origin in production. The library should read `/.well-known/openid-configuration` from that origin and check that the returned `issuer` matches exactly.

| Setting | Value |
| --- | --- |
| Grant type | `authorization_code` |
| Client authentication | `client_secret_basic` (HTTP Basic) |
| Proof Key for Code Exchange (PKCE) | Required with `S256` |
| ID token signature | `ES256` |
| Redirect URI | The exact registered callback, including the port, path, trailing slash and any query |

Keep the client secret, PKCE verifier and tokens on the backend. Give the browser a secure session cookie. Keep credentials out of React, browser storage, URLs and logs.

### 3. Start a login

For each attempt, generate independent random values for `state`, `nonce` and a PKCE verifier. Save them together on the app's backend for that browser. The library should send the browser to `GET /oauth2/authorize` with these parameters.

| Parameter | Value or purpose |
| --- | --- |
| `client_id` and `redirect_uri` | The app's ID and registered callback. |
| `response_type` | `code` |
| `scope` | Space-separated approved scopes. Include `openid`. |
| `state` | Lets the app match the callback to this browser's request. |
| `nonce` | Lets the app match the ID token to this sign-in. |
| `code_challenge_method` | `S256` |
| `code_challenge` | The SHA-256 hash of the ASCII verifier, encoded as base64url without padding. |
| `prompt` | Optional. Use `none` to check for an existing login without showing a form. |

Each parameter may appear once. Extra parameters and query strings over 4,096 characters are rejected. If `prompt=none` returns `login_required` at a valid callback, let the user start an interactive sign-in without `prompt`.

### 4. Handle the callback

1. Check `state` against the saved request before processing a code or an error. Reject missing, expired or reused requests.
2. Send a form-encoded `POST /oauth2/token` from the backend. Authenticate with HTTP Basic using the client ID and secret. Send `grant_type=authorization_code`, `code`, the original `redirect_uri` and `code_verifier`. [CodeExchangeProvider](../server/src/main/java/me/chetqn/auth/security/CodeExchangeProvider.java) ensures that only one exchange can succeed for the same code.
3. Check the ID token's ES256 signature using the public keys at `/oauth2/jwks`. Validate the issuer, audience, issue time, expiry, nonce and authorized party (`azp`) when present.
4. Use **`(iss, sub)`** as the app's user key. Together they identify the issuer and the account. Email addresses can change.
5. If the app needs `/userinfo`, send the access token as a bearer token from the backend. Check that the returned `sub` matches the ID token.
6. Create the app's own session. Redirect to a clean page so the callback code stays out of later requests.

The discovery document also lists `/oauth2/introspect` and `/oauth2/revoke`. This setup has no refresh tokens, public app registration or separate consent page. Register only apps you trust with the approved details.

## Link a sign-in method

Suppose you used Google first. Later you choose GitHub with the same email. Chetqn Auth asks you to use your original method. A matching email alone does not prove you control the existing account.

1. Sign in with Google and complete two-step verification if it is on. Open **Security → Connected accounts → Link GitHub**.
2. [ProviderLinkService](../server/src/main/java/me/chetqn/auth/service/ProviderLinkService.java) checks that you signed in recently. It ties the request to your account, session and sign-in time. Starting another link replaces the first attempt.
3. [SocialLoginService](../server/src/main/java/me/chetqn/auth/service/SocialLoginService.java) checks the verified address. GitHub must return the verified primary email. Google must confirm the email is verified. The server trims spaces and compares the addresses in lowercase.
4. Review the result. **Cancel** leaves the account as it was. **Confirm link** sends a one-time review token. The server checks the account again and saves the new method in `social_accounts`.

The same provider identity can belong to only one account. Each account can have one identity per provider. Linking keeps the account ID, role, profile, password and authenticator. It ends other central sessions and renews the current one. Future sign-ins use the provider's stable ID and still require any configured second step.

## Account protection

- **Email sign-up.** A request stays in `email_verifications` until the correct code arrives. Only then does the server create a row in `users`. A resend replaces the previous code.
- **Passwords.** A new password needs 12–128 characters. The server uses Argon2id with a 16-byte salt, 19 MiB of memory, two passes and one lane. A first password needs a recent sign-in. A change needs the current password.
- **Recovery.** A password reset request gives the same response for known and unknown addresses. A successful reset ends all central sessions and leaves two-step verification in place. The database stores protected hashes of email codes, reset links and recovery codes.
- **Authenticator.** Setup needs a recent sign-in. The six-digit time-based one-time password (TOTP) changes every 30 seconds. The server allows one time step of clock difference either way and remembers the last accepted step to prevent reuse. [Secrets](../server/src/main/java/me/chetqn/auth/security/Secrets.java) encrypts each authenticator secret with AES-256-GCM and binds it to its account.
- **Recovery codes.** The user sees eight single-use codes at setup or replacement. A new set invalidates the old one. Disabling the authenticator or replacing codes needs fresh proof.
- **Sessions.** [SessionService](../server/src/main/java/me/chetqn/auth/service/SessionService.java) changes the session ID and CSRF token at sign-in. The session records the account ID, a security version, the sign-in time and a short device description. A password or authenticator change ends other sessions. A new security version also invalidates unfinished second steps.
- **Photos and logos.** The server checks the size and dimensions of each JPEG, decodes it and encodes it again at 256 × 256 pixels. It limits JSON bodies to 240,000 bytes. Caddy also limits incoming requests.

## Admin access

Every new account starts as `USER`. With no admins in the database, a server operator can run [admin.sh](../scripts/admin.sh) for an active account with an authenticator. The database holds a hash of one setup key for that account. Requesting another key replaces the first.

[AdminAccess](../server/src/main/java/me/chetqn/auth/service/AdminAccess.java) checks the key, a recent login and a fresh authenticator code. It checks again that no admin exists, sets the account's role to `ADMIN` and removes the setup key. See [first admin setup](LOCAL.md#first-admin-on-an-empty-installation).

- Every admin has the same permissions. Each admin request checks the account status, role, authenticator, security version and panel unlock. Each change needs a fresh authenticator code. Recovery codes cannot unlock the panel or approve a change.
- [AdminUsers](../server/src/main/java/me/chetqn/auth/service/AdminUsers.java) allows an admin to promote another active user with an authenticator. Admins can remove another admin's role. They cannot block themselves or remove their own role. An admin must become a regular user before being blocked.
- Changing another user's access or signing that user out ends their central sessions and clears pending login challenges and saved app grants. Revoking a single session ends only that session.
- [ClientRegistry](../server/src/main/java/me/chetqn/auth/service/ClientRegistry.java) accepts only enabled apps registered in the admin panel. Changing the callback, scopes, status or secret clears pending requests and stored grants for that app. A grant records the access the server gave the app.
- [ApplicationService](../server/src/main/java/me/chetqn/auth/service/ApplicationService.java) stores a hash of each client secret. It returns the secret once when created or replaced. A revision number prevents one admin from overwriting another's changes. A stale edit returns `409`.

## Where the code runs

| Component | Job |
| --- | --- |
| [React](../frontend/src/app.tsx) | Shows the pages and sends requests to the [browser API](../frontend/API.md) on the same site. It sends the latest CSRF token with each form. |
| [Vite](../frontend/vite.config.ts) or [Caddy](../Caddyfile) | Serves React and forwards API and sign-in requests to Spring Boot. Vite runs locally and Caddy serves HTTPS in production. |
| [Spring Boot](../server/src/main/java/me/chetqn/auth/) | Controllers receive requests. Services check permissions, send email, update accounts and run the sign-in flow. |
| [MySQL](../server/src/main/resources/db/migration/) | Stores accounts, sessions, registered apps and short-lived login data. Spring Data JPA handles account records. JDBC handles direct SQL, including one-time use of codes. |

Spring Security checks three groups of requests in order. The first matching group handles the request.

| Order | Rules |
| --- | --- |
| 1. [Authorization server](../server/src/main/java/me/chetqn/auth/config/AuthorizationServerConfig.java) | Handles OIDC discovery, authorization, tokens, public keys and UserInfo. Only UserInfo accepts a bearer token as the user's login. |
| 2. [Google and GitHub](../server/src/main/java/me/chetqn/auth/config/OAuthClientConfig.java) | Handles provider redirects and callbacks. It discards provider tokens after looking up the profile. A required second step must finish before the central login starts. |
| 3. [Account and admin API](../server/src/main/java/me/chetqn/auth/config/SecurityConfig.java) | Checks session access and CSRF, resumes app sign-in and allows internal health checks. It denies other requests by default. |

## Storage and expiry

| Item | Default limit |
| --- | --- |
| Email code | 10 minutes and six attempts. Wait 30 seconds before a resend. |
| Password reset link | 15 minutes. Only the newest link works, once. |
| Two-step sign-in | 10 minutes and six attempts |
| Authenticator setup, provider request or connected app request | 10 minutes each |
| First admin setup key | 10 minutes, single use |
| Provider link review | Up to 10 minutes, ending sooner if the sign-in is no longer recent |
| Recent sign-in | 15 minutes from sign-in |
| Admin panel | 15 minutes from unlock |
| App authorization code | 2 minutes, single use |
| Access token and ID token | 15 minutes |
| Central session | 24 hours of inactivity or 7 days from sign-in, whichever comes first |
| Activity events | About 90 days |

[Application settings](../server/src/main/resources/application.properties) define most time limits. The server checks expiry when a value is used. [ExpiryCleanup](../server/src/main/java/me/chetqn/auth/service/ExpiryCleanup.java) runs about every 10 minutes. Spring Session separately removes expired sessions.

### Restarts and backups

On startup, Flyway applies new [database migrations](../server/src/main/resources/db/migration/) and Hibernate checks the mapped tables. Keep applied migrations unchanged. MySQL uses InnoDB, `utf8mb4`, UTC times and case-sensitive identifiers. See the [table guide in Hinglish](GUIDE-HINGLISH.md#mysql-ki-17-tables).

With the same database and keys, accounts, app registrations and unexpired sessions can survive a server restart. The session and authorization tables contain sensitive data. A [backup restore](DEPLOYMENT.md#backup-and-recovery) skips temporary login data, so users sign in again.

### Operating limits

The default setup runs one Java server. Bucket4j tracks request limits in memory. Limits reset when the server restarts. [EmailService](../server/src/main/java/me/chetqn/auth/service/EmailService.java) queues messages after the database saves the change. The [templates](../server/src/main/resources/templates/) provide HTML and plain text, with the logo inside the email.

The queue lives in memory. After a mail failure, request a new code or reset link. A healthy server can still have a mail problem. Check delivery separately. Before running several servers, plan how they will share rate limits and handle mail delivery.
