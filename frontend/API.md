# Browser API

The Chetqn Auth frontend uses this API to show forms, check sign-in and manage accounts. It calls Spring Boot on the same site. If you are adding **Sign in with Chetqn** to another website, follow the [OpenID Connect guide](../docs/ARCHITECTURE.md#integrating-a-trusted-app) instead.

[Session](#session) · [Sign-in](#sign-in-and-recovery) · [Account](#account-settings) · [Admin](#admin-panel) · [Redirects](#provider-and-app-redirects) · [Errors](#errors)

## Session

Start with `GET /api/session`. The browser sends its session cookie automatically. A new visitor gets a session and a CSRF token. The token helps the server check that a form came from this site.

```json
{
  "csrfToken": "example-only",
  "user": null,
  "challenge": null,
  "continueAuthorization": false
}
```

For each `POST`, send JSON, include the cookie and set `X-CSRF-TOKEN` to the latest `csrfToken`. Use `{}` when there are no fields. The [HTTP client](src/lib/api.ts) does this for the app. The server sets `Cache-Control: no-store`.

**Keep the latest session.** After sign-in or a security change, the server can replace the session ID and CSRF token. If a response contains `{session, codes}`, use the nested `session` for the next request.

| Session field | How the UI uses it |
| --- | --- |
| `csrfToken` | Keep it in memory for the next POST. |
| `user` | A signed-in account, or `null` while sign-in is incomplete. |
| `challenge` | The next verification step, or `null` if none is pending. |
| `application` | When present, this gives the approved app name, ID, icon and any logo for this sign-in. |
| `continueAuthorization` | When true with a signed-in user, [return to the requesting app](#return-to-a-connected-app). |

The cookie is host-only, HttpOnly and `SameSite=Lax`. Local HTTP uses `CHETQN_SESSION`. Production uses `__Host-CHETQN` with `Secure` and path `/`. Keep credentials and tokens out of browser storage.

### Signed-in account

All fields in this table belong to `user`.

| Fields | Meaning |
| --- | --- |
| `id`, `role` | Stable account ID and either `USER` or `ADMIN`. |
| `name`, `email`, `avatar` | Profile details. A null avatar tells the UI to show initials. |
| `passwordChangedAt` | ISO 8601 date and time, or `null` when no password is set. |
| `twoFactor`, `recoveryCodesRemaining` | Whether an authenticator is enabled and how many backup codes remain. |
| `lastSignIn` | The current session's `device` and ISO 8601 sign-in time `at`. |
| `providers` | Enabled providers and their link status, for example `[{"id":"github","linked":true}]`. |
| `pendingLink` | Optional `{provider, token}` for a [link awaiting review](#linking-a-provider). |
| `adminSetup` | True for the account selected to become the first admin while setup is open. |
| `adminUntil` | Admin unlock expiry in milliseconds since 1 January 1970 UTC, or `null` when locked. |

### Choose the next page

| Response | Next step |
| --- | --- |
| `challenge.step` is `email` | Open `/verify-email`. Show `name` and `email`. Use `resendAt` and `expiresAt` in milliseconds since 1970 UTC for the timers. |
| `challenge.step` is `two-factor` | Open `/two-step-verification`. Ask for an authenticator or recovery code. |
| `user` is present | Resume the connected app flow if requested. Otherwise, go to `/dashboard` after sign-in. |
| Both `user` and `challenge` are null | Show the guest pages. |

In the tables below, **Session** means the full response from `GET /api/session`. Combine the prefix and the path in each row. For example, `/api/auth` and `/login` give `POST /api/auth/login`.

## Sign-in and recovery

These paths start with `/api/auth`. Sign-in and recovery actions are for guests. Logout also accepts a guest session.

| POST path | JSON fields | Success |
| --- | --- | --- |
| `/register` | `name`, `email`, `password` | Session with an email challenge. The account is created after verification. |
| `/verify-email` | `code` | Signed-in session. |
| `/resend` | `{}` | Session with new resend and expiry times. The previous code stops working. |
| `/login` | `email`, `password` | Signed-in session or a two-step challenge. |
| `/two-factor` | `method`, `code` | Signed-in session. |
| `/forgot-password` | `email` | `{}` for a valid request, whether the account exists or not. |
| `/reset-password` | `token`, `password` | Guest session. The link is used up and old central sessions end. |
| `/logout` | `{}` | Guest session for this browser. |

If `POST /api/auth/login` returns `{"step":"two-factor"}` in `challenge`, ask the user for a code. Send the code to `POST /api/auth/two-factor` with the latest CSRF token. For example, the JSON body for an authenticator code looks like this.

```json
{
  "method": "authenticator",
  "code": "012345"
}
```

Keep codes as strings to preserve leading zeros. A reset link opens `/reset-password?token=…`. Send the 43-character token in the reset request body. Never log that URL.

## Account settings

These paths start with `/api/account` and require a signed-in account.

| POST path | JSON fields | Success |
| --- | --- | --- |
| `/profile` | `name`, `avatar` | Session with the saved profile. Send `null` to remove the photo. |
| `/password` | `currentPassword`, `password` | Session. For a first password, sign in again if needed and send `currentPassword` as an empty string. |
| `/providers/start` | `provider` | `{authorizationUrl}` to begin linking Google or GitHub. |
| `/providers/finish` | `token`, `confirm` | Session. Send boolean `true` to approve or `false` to cancel. |
| `/two-factor/setup` | `{}` | Base32 `secret` and an `otpauth` URI in `uri`. Keep both private. |
| `/two-factor/enable` | `code` | `{session, codes}` with eight new recovery codes. |
| `/two-factor/disable` | `method`, `code` | Session. Admins must keep their authenticator enabled. |
| `/recovery-codes` | `method`, `code` | `{session, codes}` with a new set. All old codes stop working. |
| `/logout-all` | `{}` | Guest session after ending this account's central sessions. |
| `/admin/claim` | `key`, `code` | Session with the first admin activated and the panel unlocked. |
| `/admin/unlock` | `code` | Session with admin access unlocked for 15 minutes. |
| `/admin/lock` | `{}` | Session with admin access locked. The account stays signed in. |

### Input rules

- **Name and email.** Names allow 1–80 characters after trimming. The server trims and lowercases email addresses. The email limit is 254 characters.
- **Passwords.** New passwords allow 12–128 characters. Preserve spaces. To change an existing password, supply the current one and choose a different value.
- **Codes.** Email and authenticator codes have six digits. A `method` is either `authenticator` or `recovery`. For recovery, send 12 uppercase letters or digits without spaces or hyphens. Only display new recovery codes when issued.
- **Recent sign-in.** Setting a first password, setting up an authenticator, linking a provider and claiming the first admin role require sign-in within the last 15 minutes.
- **Images.** A photo or logo must be `null` or a `data:image/jpeg;base64,` URL of at most 200,000 characters. The [image editor](src/account/photo.ts) takes JPG, PNG or WebP up to 5 MiB and crops the center to 256 × 256 pixels. The server checks the JPEG and encodes it again. The JSON body limit is 240,000 bytes.

## Admin panel

The first admin uses a one-time, 64-character lowercase hex key and a fresh authenticator code. Claim and unlock both replace the session ID and CSRF token. See [first admin setup](../docs/LOCAL.md#first-admin-on-an-empty-installation).

The following paths start with `/api/admin`. Each request needs an active admin account with an authenticator and an unlocked panel. Every POST also needs the current CSRF token and a **fresh six-digit code from the acting admin's authenticator**. A recovery code cannot approve an admin action.

| Method and path | Request or result |
| --- | --- |
| `GET /overview` | Account and session counts, 14 days of sign-ups in UTC, recent events, issuer and integration status. |
| `GET /users` | Search with `q` for a name, email or exact ID. Optional `status` is `active`, `blocked` or `staff`. The last one selects admins. |
| `GET /users/{id}` | One user's profile, role, sign-in methods, security status and session count. |
| `POST /users/{id}` | Send `code` and `action`. Choose `PROMOTE`, `DEMOTE`, `BLOCK`, `UNBLOCK` or `SIGN_OUT`. |
| `GET /sessions` | Optional `userId` filters the list. The public session reference differs from the private cookie ID. |
| `POST /sessions/{id}/revoke` | Send `code` to end another session by its public reference. |
| `GET /activity` | Optional `type` filters events, for example `SIGNED_IN`. |
| `GET /applications` | List registered apps. |
| `GET /applications/{id}` | Read an app by client ID. The response excludes its secret. |
| `POST /applications` | Send `name`, `website`, `callback`, `logo`, `scopes` and `code`. |
| `POST /applications/{id}` | Send the same fields with the latest `revision` to save edits. |
| `POST /applications/{id}/status` | Send `revision`, `code` and an `action` of `ENABLE`, `DISABLE` or `ROTATE`. |

Lists accept `page` starting at 1. Responses have `items`, `total`, `page` and `pageSize`. The server returns up to 12 apps or 20 users, sessions or events per page.

User changes and session revocation return `{"success":true}`. An admin can give admin access to an active user with an authenticator. Changes to a user's access end their central sessions and clear their stored app grants. Remove an admin's role before blocking that account. Admins cannot change their own access through these endpoints.

### Register an app

Example body for `POST /api/admin/applications`. Replace the example URLs and code. The name limit is 64 characters. Each URL has a limit of 1,000 characters.

```json
{
  "name": "My Blog",
  "website": "https://blog.example.com",
  "callback": "https://blog.example.com/auth/callback",
  "logo": null,
  "scopes": ["openid", "profile"],
  "code": "012345"
}
```

App changes return an `application` object and an optional `secret`. Only registration and rotation return a secret. Show it once so the admin can save it on the app's backend. If the server reports a stale revision, reload the app and review the changes before submitting again.

## Linking a provider

1. From **Security → Connected accounts**, call `/api/account/providers/start` with `google` or `github`. Check the HTTPS destination against the selected provider before navigating. Starting again replaces the previous attempt.
2. After the callback, `/security?link=review` opens a review only if the session also contains `user.pendingLink`. The verified email must match the current account. An identity already in use cannot be reassigned.
3. Send the 43-character review token and the user's decision to `/api/account/providers/finish`. The review lasts up to 10 minutes and ends when the recent sign-in window closes.
4. Approval ends other Chetqn Auth sessions and refreshes this session. Cancellation leaves the account unchanged.

The callback can return `link=mismatch`, `conflict`, `expired` or `failed`. Show the reason and let the user try again. Keep the review token in memory.

## Provider and app redirects

Google and GitHub sign-in starts with a browser visit to `/oauth2/authorization/google` or `/oauth2/authorization/github`. Spring handles `/login/oauth2/code/{registrationId}`. It sends the browser to the dashboard or to two-step verification.

On `/sign-in`, `error=existing` asks the user to sign in with their original method. `error=unavailable` means the provider is disabled. `error=provider` covers a cancelled or failed login.

### Return to a connected app

An app starts at `/oauth2/authorize`. For a guest, the server saves the validated request and opens `/sign-in?flow=…`. The handle has 43 URL-safe characters and is tied to that browser session.

- Keep `flow` on sign-in links and provider starts. Send it as `X-Auth-Flow` on API requests in that tab.
- Show the app name and logo from `session.application` only. Ignore any return URL supplied by the browser.
- When `user` is present and `continueAuthorization` is true, navigate to `/oauth2/continue?flow=…`. The server uses the handle once and checks the original request again.

See [the full sign-in flow](../docs/ARCHITECTURE.md#a-connected-sign-in) for the client callback and token exchange.

## Errors

The JSON API returns a safe `message` when possible. The frontend uses a general message for server errors and refreshes the session on `401`, `403` and `410`.

| Status | What to do |
| --- | --- |
| `400` | Check the fields and verification code. |
| `401` | Refresh the session and sign in if needed. |
| `403` | Check the current CSRF token, sign-in time, role and admin unlock. |
| `404` | Reload the users or applications list. The record may be gone. |
| `409` | Reload the current record and resolve the conflict. |
| `410` | Start a fresh challenge or link request. |
| `413` | Reduce the request size. Check the image format and size. |
| `429` | Wait before trying again. |
| `5xx` | Check service health. Avoid logging passwords, codes, cookies and request bodies. |

The standalone [demo](demo/store.ts) alone provides `/api/demo/provider`, `demo`, `demoCode`, `demoRecoveryCode` and `demoResetToken`. Spring Boot never sends these values.

**Source references** · [Controllers](../server/src/main/java/me/chetqn/auth/controller/) · [Java data types](../server/src/main/java/me/chetqn/auth/dto/) · [Frontend types](src/lib/contracts.ts) · [Admin types](src/admin/types.ts)
