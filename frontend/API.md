# Chetqn Auth frontend API

[Spring Boot](../server/src/main/java/me/chetqn/auth/controller/) implements these endpoints. [The TypeScript contract](./src/lib/contracts.ts) defines the request and response fields. [The HTTP client](./src/lib/api.ts) sends same-origin requests. [The Vite fixtures](./demo/store.ts) exercise these shapes locally. They are excluded from the static build.

## Session

`GET /api/session` returns JSON and sets or resumes a server-side session. Even a guest needs a CSRF token.

```json
{
  "csrfToken": "opaque-value",
  "user": null,
  "challenge": null,
  "continueAuthorization": false
}
```

Each POST below sends JSON and the latest token in `X-CSRF-TOKEN`. A successful action returns a new session snapshot unless the table gives another result. Responses use JSON with `Cache-Control: no-store`. The host-only HttpOnly session cookie uses `SameSite=Lax`. Production uses a Secure `__Host-CHETQN` cookie. The local HTTP profile uses `CHETQN_SESSION`. Sign-in rotates the ID and CSRF token. Keep the latest token from the returned snapshot, including nested `session` responses.

| Session field           | Meaning                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `user`                  | Null until authentication is complete. Then supply `name`, `email`, `avatar`, `passwordChangedAt`, `twoFactor`, `recoveryCodesRemaining` and `lastSignIn`.         |
| `avatar`                | Null for initials or a JPEG data URL. The editor center-crops to 256 × 256 pixels before submission. Validate uploads server-side.                                 |
| `passwordChangedAt`     | ISO 8601 timestamp or null for an account without a password.                                                                                                      |
| `lastSignIn`            | An object with a displayable `device` and ISO 8601 `at` time for the current session.                                                                              |
| `user.id`, `user.role` | Stable account ID and either `USER` or `ADMIN`. All admins have equal privileges. |
| `user.adminSetup` | True only for the currently nominated account before the first admin is activated. |
| `user.adminUntil` | Null or the expiration of the current login's admin unlock in epoch milliseconds. |
| `user.providers`        | Enabled providers and their link status, e.g. `[{"id":"google","linked":true},{"id":"github","linked":false}]`. Omitted by the standalone demo.                    |
| `user.pendingLink`      | Optional `{provider, token}` for a verified link awaiting a decision in this session. Keep the 43-character token in memory only.                                  |
| `challenge` | Null, `{"step":"two-factor"}` or `{"step":"email","name":"Test User","email":"test@example.com","resendAt":1797245700000,"expiresAt":1797246270000}`. Both deadlines use epoch milliseconds. Resend updates both. |
| `application`           | Optional server-approved metadata such as `{"id":"notes","name":"Notes","icon":"notes"}`. Icons are `notes`, `link` or `app`.                                      |
| `continueAuthorization` | Set to true once an authenticated session can resume a server-held OAuth authorization request.                                                                    |

## JSON endpoints

All paths in the table are relative to `/api`. Empty requests send `{}`.

| POST path                     | Request                       | Result                                                                                                          |
| ----------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `/auth/login`                 | `email`, `password`           | Session or pending two-step challenge                                                                           |
| `/auth/register`              | `name`, `email`, `password`   | Session with email challenge                                                                                    |
| `/auth/verify-email`          | `code`                        | Updated session                                                                                                 |
| `/auth/resend`                | Empty                         | Updated challenge including the new resend deadline                                                             |
| `/auth/forgot-password`       | `email`                       | Return `{}` regardless of registration status. Send a reset email to eligible accounts.                         |
| `/auth/reset-password`        | `token`, `password`           | Guest session after consuming the link and revoking previous sessions                                           |
| `/auth/two-factor`            | `method`, `code`              | Authenticated session                                                                                           |
| `/auth/logout`                | Empty                         | Guest session                                                                                                   |
| `/account/profile`            | `name`, `avatar`              | Updated session                                                                                                 |
| `/account/providers/start`    | `provider`                    | `{authorizationUrl}` for the selected provider, `google` or `github`                                            |
| `/account/providers/finish`   | `token`, `confirm`            | Updated session. Boolean `true` approves the link and rotates the session ID and CSRF token. `false` cancels.   |
| `/account/password`           | `currentPassword`, `password` | Updated session. For a first password, the current value is empty. Enforce recent authentication on the server. |
| `/account/two-factor/setup`   | Empty                         | `secret` in Base32 and `uri` using the otpauth scheme                                                           |
| `/account/two-factor/enable`  | `code`                        | `session` and one-time display of `codes`                                                                       |
| `/account/two-factor/disable` | `method`, `code`              | Updated session                                                                                                 |
| `/account/recovery-codes`     | `method`, `code`              | `session` and a fresh `codes` array. Revoke the old set.                                                        |
| `/account/admin/claim` | `key`, `code` | Activate the nominated first admin using a one-time 64-character lowercase hex key and a fresh authenticator code. |
| `/account/admin/unlock` | `code` | Unlock for 15 minutes with a fresh authenticator code. Both activation and unlock rotate the session ID and CSRF token. |
| `/account/admin/lock` | Empty | Clear the admin unlock while retaining the signed-in account. |
| `/account/logout-all`         | Empty                         | Guest session after invalidating every session for that user                                                    |

Use strings for six-digit codes so leading zeros survive. The two verification methods are `authenticator` and `recovery`. The UI accepts 12 alphanumeric recovery characters in groups of four and sends uppercase text without separators. New passwords must contain 12 to 128 characters. The UI accepts up to 80 characters for a name.

Errors use a non-2xx status with a user-safe `message`. Expect 400 for invalid fields or proofs, 401 for an expired session, 403 for invalid CSRF or a recent-login requirement, 409 for conflicts, 410 for expired challenges, 413 for an oversized request and 429 for throttling. The UI refreshes session state on 401, 403 and 410. The client replaces server error details with a generic message for 5xx responses.

## Admin panel

All paths below are relative to `/api/admin`. The server checks the current account, role, authenticator, security version and active admin unlock on every request. Each POST requires the current CSRF token and the acting admin's fresh six-digit authenticator `code`. A recovery code cannot authorize an admin operation. See [admin types](./src/admin/types.ts).

| Operation | Arguments and result |
| --- | --- |
| `GET /overview` | Counts, 14 days of registrations, recent activity, issuer and integration status. |
| `GET /users`, `GET /users/{id}` | Search with `q`, optional `status=active\|blocked\|staff` and `page`. The `staff` filter selects admins. The detail route returns one account. |
| `POST /users/{id}` | Send `action` and `code`. Actions are `PROMOTE`, `DEMOTE`, `BLOCK`, `UNBLOCK` and `SIGN_OUT`. Success returns `{"success":true}`. |
| `GET /sessions`, `POST /sessions/{id}/revoke` | Filter by `userId` and `page`. Revoke a different session by its public reference with `code`. |
| `GET /activity` | Filter by `type` and `page`. |
| `GET /applications`, `GET /applications/{id}` | Paginated applications or a single registered app, without a secret. |
| `POST /applications`, `POST /applications/{id}` | Send `name`, `website`, `callback`, optional `logo`, `scopes` and `code`. Edits require `revision`. |
| `POST /applications/{id}/status` | Send `action` (`ENABLE`, `DISABLE` or `ROTATE`), `revision` and `code`. |

List responses use `{items,total,page,pageSize}` starting at page 1. Application mutations return `{application,secret?}`. Only creation and rotation include the one-time secret. A stale revision returns 409.

An admin can promote an enabled user with an authenticator or demote another admin. Demote an admin before blocking the account. Self-directed user actions are forbidden. A role change ends the target account's sessions and revokes its stored grants. The target signs in again. Admins cannot disable their own authenticator.

## Linking a provider

Both endpoints require an authenticated account and the current CSRF token. Start and approval require sign-in within 15 minutes. Start from **Security → Connected accounts**. Navigate only to the selected provider's HTTPS origin. Spring binds the OAuth state and provider to the current account and browser session. A new start supersedes the previous linking attempt.

The provider returns to its usual callback. A matching verified email and an available identity lead to `/security?link=review`. Show the confirmation dialog only when the session also has a matching pending review. The query string alone grants no permission. Submit the review token in the POST body. A review expires after at most 10 minutes or when the recent-login window ends. Approval ends other central sessions. Cancellation leaves sign-in methods unchanged.

Link errors return to `/security` with `link=mismatch`, `conflict`, `expired` or `failed`. A missing, cancelled or superseded review cannot be approved. Refresh the session if approval reports a conflict. Keep provider subjects and upstream tokens on the server.

## Provider and app redirects

The provider buttons navigate to `/oauth2/authorization/google` or `/oauth2/authorization/github`. Spring Security handles the provider callbacks under `/login/oauth2/code/{registrationId}`. On success, redirect to `/dashboard` or to `/two-step-verification` for a pending challenge. Failures return to `/sign-in?error=provider`. `error=existing` requests the original sign-in method and `error=unavailable` indicates a disabled provider.

A connected app starts at `/oauth2/authorize`. The server validates the request, binds it to the browser session in MySQL and opens `/sign-in?flow=…` for a guest. React preserves this opaque 43-character handle on sign-in links and provider starts. It sends the handle as `X-Auth-Flow` on JSON requests. Spring associates the handle with the provider state and restores it on callback.

When `continueAuthorization` is true and `user` exists, the browser navigates to `/oauth2/continue?flow=…`. The backend consumes the pending request, validates the registered redirect URI again and completes OAuth. A missing, expired or unrelated flow supplies no application label. No caller-supplied URL is used as the frontend redirect destination. See [the connected sign-in flow](../docs/ARCHITECTURE.md#a-connected-sign-in).

Real responses omit `demo`, `demoCode`, `demoRecoveryCode` and `demoResetToken`. The local-only route `/api/demo/provider` belongs to the Vite fixtures. Send reset links to `/reset-password?token=…` with short-lived, single-use opaque tokens. Avoid logging reset URLs and request bodies.
