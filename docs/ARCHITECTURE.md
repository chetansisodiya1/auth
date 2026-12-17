# Chetqn Auth architecture

Chetqn Auth has two roles. It is a client of Google and GitHub for social login. It is also the OpenID Connect issuer for a private list of trusted applications. Email and password sign-in reaches the same central session as social sign-in.

## Components

- [React](../frontend/src/app.tsx) renders sign-in, verification and account settings. It sends same-origin JSON and the latest CSRF token. Provider credentials, client secrets and OAuth tokens stay on servers.
- [Spring Boot](../server/src/main/java/me/chetqn/auth/) owns the account, policy, authorization and session lifecycle. Controllers delegate to services. Spring Data JPA manages account records. Transactional JDBC handles challenges, atomic consumption and protocol storage.
- [MySQL](../server/src/main/resources/db/migration/) stores persistent identity, authorization and session data. Flyway runs migrations at startup. Hibernate validates the mapped schema.
- [Caddy](../Caddyfile) serves the React build and routes protocol and API requests to Spring Boot on the same HTTPS origin. Vite performs this proxy role in development.

The server uses three ordered security chains.

| Order | Paths and responsibility |
| --- | --- |
| 1 | [AuthorizationServerConfig](../server/src/main/java/me/chetqn/auth/config/AuthorizationServerConfig.java) handles the issuer endpoints, OIDC discovery, JWKS and UserInfo. Only UserInfo consumes bearer authentication. |
| 2 | [OAuthClientConfig](../server/src/main/java/me/chetqn/auth/config/OAuthClientConfig.java) handles provider redirects and callbacks. Its upstream authentication is request-scoped. Provider access tokens are discarded after the profile lookup. |
| 3 | [SecurityConfig](../server/src/main/java/me/chetqn/auth/config/SecurityConfig.java) handles the [JSON contract](../frontend/API.md), central session checks, CSRF, the continuation endpoint and internal health checks. Other requests are denied by default. |

## A connected sign-in

1. An app backend creates high-entropy state, nonce and PKCE verifier values and saves them in its own short-lived, browser-bound login transaction. It redirects the browser to the issuer's `/oauth2/authorize` endpoint.
2. [RequestGuard](../server/src/main/java/me/chetqn/auth/security/RequestGuard.java) and Spring validate the registered client, exact callback, requested scopes, authorization code response type and S256 challenge. With a valid central session, Spring can immediately return a code. A guest with `prompt=none` receives `login_required` at the validated callback.
3. For interactive sign-in, [AuthorizationService](../server/src/main/java/me/chetqn/auth/service/AuthorizationService.java) saves the original query in MySQL with a browser binding and a ten-minute lifetime. React receives an opaque `flow` handle. It sends `X-Auth-Flow` to get trusted application metadata for the current tab. No arbitrary return URL passes through the UI.
4. The user signs in with email, Google or GitHub. Registration requires email verification. A configured authenticator requires a TOTP or unused recovery code. Before the final challenge succeeds, there is no authenticated central principal, account access or authorization code.
5. [SessionService](../server/src/main/java/me/chetqn/auth/service/SessionService.java) rotates the session ID, replaces the CSRF token and stores the account ID, security version, sign-in time and a short device description. A direct sign-in opens `/dashboard`. A connected sign-in resumes `/oauth2/continue?flow=…`.
6. The server checks the browser binding and atomically consumes the handle. The browser returns to the saved authorization request for fresh validation. The issuer redirects to the registered callback with `code` and the app's original `state`.
7. The app checks state before sending the code, original redirect URI and verifier to `/oauth2/token` with HTTP Basic client authentication. [CodeExchangeProvider](../server/src/main/java/me/chetqn/auth/security/CodeExchangeProvider.java) locks the authorization row during Spring's code exchange. Two concurrent redemptions cannot both succeed.
8. The app verifies the ID token and creates its own local session. A second app obtains a different code and its own session while the central session remains valid.

The app transaction and upstream Google or GitHub transaction have independent state. [ProviderRequests](../server/src/main/java/me/chetqn/auth/security/ProviderRequests.java) keeps up to eight expiring provider requests per session, each with its own app handle. Authentication is shared by tabs in one browser session. The pending authorization requests stay separate. There is one active email or second-factor challenge per browser session.

## Integrating a trusted app

Register the backend from **Admin → Applications** in the dashboard. See [the deployment guide](DEPLOYMENT.md#activate-the-first-admin-and-register-apps). Client IDs and hashed secrets live in MySQL. [Notes and Links](../samples/apps.mjs) remain optional loopback examples after you register their callbacks and copy the generated credentials into `.local/dev.env`. The samples keep their own sessions in memory and are for development only.

Use a maintained OIDC client library. Configure the issuer explicitly. Resolve discovery from `/.well-known/openid-configuration` and require an exact issuer match. The app backend should make the token and UserInfo requests. Keep secrets, verifier and tokens out of React, local storage and URLs.

| Authorization parameter | Value |
| --- | --- |
| `client_id`, `redirect_uri` | Registered ID and exact callback including port, path and any query |
| `response_type` | `code` |
| `scope` | Space-separated subset of the app's allowlist, always including `openid` |
| `state`, `nonce` | Independent random values, unique for each attempt |
| `code_challenge_method`, `code_challenge` | `S256` and unpadded base64url of SHA-256 over the ASCII verifier |
| `prompt` | Optional `none` for a silent attempt |

Check the ES256 signature using the issuer's JWKS. Validate issuer, audience, expiry, issued-at time, nonce and authorized party when present. Use the pair `(iss, sub)` as the stable account identifier. An email address can change. Check that UserInfo returns the same `sub` as the ID token. Only `profile` releases `name` and only `email` releases `email` and `email_verified`. Apps decide their own permissions.

The issuer publishes `/oauth2/jwks`, `/userinfo`, `/oauth2/introspect` and `/oauth2/revoke` in discovery. Tokens expire after 15 minutes. The only registered grant is authorization code. There are no refresh tokens, third-party consent screens or public client registrations.

## Account policy

- Passwords use Argon2id with a 16-byte salt, 19 MiB of memory, two iterations and parallelism one. New passwords contain 12–128 characters. Each trusted client has a separate hashed secret.
- Pending email registrations live outside the user table. Email codes and reset tokens are keyed digests. Only a verified address creates an account. Password reset responses do not reveal whether the address exists.
- Google requires a verified OIDC email. GitHub requires the verified primary address from its email API. The server identifies a returning user by provider and stable subject. A new subject with an existing email sends the guest back to the original sign-in method. The user can then [link the provider](#link-a-sign-in-method).
- Authenticator enrollment and setting the first password require a recent login. Changing an existing password requires the current password. Disabling the authenticator and replacing recovery codes require a fresh factor proof.
- TOTP uses six digits, 30-second periods and one step of clock skew in either direction. The last accepted step prevents replay. Secrets use AES-256-GCM with account-specific associated data. Eight single-use recovery codes are shown at enrollment or regeneration. Only their keyed digests persist.
- A password change or authenticator change invalidates other central sessions. Reset and sign-out everywhere end all central sessions. Account security versions also invalidate outstanding factor challenges. Independent app sessions and already issued tokens have their own lifetimes.
- The server checks avatar size and JPEG dimensions before full decoding, then re-encodes the 256 × 256 pixels. The JSON body limit is 240,000 bytes. Caddy applies an additional size bound at the edge.

## Link a sign-in method

1. Sign in to the existing account and complete any required second factor. **Security → Connected accounts** shows the enabled providers and their link status.
2. [ProviderLinkService](../server/src/main/java/me/chetqn/auth/service/ProviderLinkService.java) requires a recent login and a CSRF-protected POST. [ProviderRequests](../server/src/main/java/me/chetqn/auth/security/ProviderRequests.java) binds the provider state to this browser session, account ID, security version and sign-in time. Starting a new link replaces the previous attempt. A guest login request cannot become a link.
3. Spring validates the OAuth response, including state, PKCE and the Google OIDC nonce. [SocialLoginService](../server/src/main/java/me/chetqn/auth/service/SocialLoginService.java) checks the verified address against the account email after trimming and lowercasing. A provider callback can stage a review in the session. It cannot create a user, switch the current account or approve the link.
4. **Confirm link** submits a one-time review token with the current CSRF token. Cancellation discards the review. On approval the server locks the existing user row, rechecks the identity binding and inserts one row in `social_accounts`. Unique keys on `(provider, subject)` and `(user_id, provider)` prevent reassignment or replacement. The account ID, OIDC subject, profile, password and second factor stay unchanged.
5. Approval increments the security version, revokes other central sessions and rotates the current session ID and CSRF token. New logins through either provider still require the configured second factor. Existing sessions at connected apps follow their own lifetimes.

## Administration and application registry

- The [V5 migration](../server/src/main/resources/db/migration/V5__admin_and_user_roles.sql) enforces two roles. New accounts start as `USER`. All existing administrators become `ADMIN` and must sign in again. Admins must stay enabled. The account ID is stable across email, Google and GitHub login.
- With zero admins, [admin.sh](../scripts/admin.sh) nominates one enabled user with an authenticator. MySQL stores a single SHA-256 digest in `admin_setup`, bound to the account ID for ten minutes. A new nomination replaces the last. [AdminAccess](../server/src/main/java/me/chetqn/auth/service/AdminAccess.java) locks and validates that row, checks for an existing admin again and requires a recent login, the one-time key and a fresh TOTP. Activation removes the proof and revokes other sessions. The script stops issuing keys once an admin exists.
- All admins have identical permissions. Every `/api/admin` request checks the enabled account, `ADMIN` role, authenticator, security version and a session unlock bound to the current login for 15 minutes. Each mutation locks and rechecks the acting account and requires a fresh TOTP. Recovery codes work for sign-in only, never for admin approval.
- [AdminUsers](../server/src/main/java/me/chetqn/auth/service/AdminUsers.java) permits granting access only to active users with an authenticator. Any admin can demote another admin. Self-demotion and self-blocking are forbidden. A target admin must be demoted before blocking. Account-level changes invalidate the target’s central sessions, pending authentication challenges and stored OAuth grants. A single-session revoke only ends that browser session.
- Applications created in the dashboard are written to `managed_applications` and Spring's `oauth2_registered_client`. [ClientRegistry](../server/src/main/java/me/chetqn/auth/service/ClientRegistry.java) resolves only clients with `enabled = 1`. Editing the callback or scopes, rotating the secret and changing the enabled status clear pending authorization requests and stored grants for that client. Secrets are hashed and returned only once at creation or rotation. Revision numbers make concurrent edits fail with `409`.
- [ActivityService](../server/src/main/java/me/chetqn/auth/service/ActivityService.java) records sign-in and administrative events in `activity_events`. The dashboard filters and paginates them and joins actor and target emails. Mail credentials and provider secrets stay in server environment files; the settings page only reports whether they are configured.

## Storage and expiry

| Data | Default |
| --- | --- |
| Email code | 10 minutes, 30-second resend delay, six attempts |
| Password reset | One current link per user, 15 minutes |
| Login challenge, TOTP enrollment, provider state and app flow | 10 minutes each |
| Provider link review | Up to 10 minutes, limited by the recent sign-in window |
| Recent sign-in window | 15 minutes |
| Admin elevation | 15 minutes, rechecked on every admin request |
| Authorization code | 2 minutes, single use |
| Access and ID tokens | 15 minutes |
| Central session | 24 hours idle, seven days absolute from successful sign-in |

[Application properties](../server/src/main/resources/application.properties) define these lifetimes. The persistence model uses InnoDB, utf8mb4, case-sensitive opaque values and UTC. Spring Session JDBC cleans up expired sessions. [ExpiryCleanup](../server/src/main/java/me/chetqn/auth/service/ExpiryCleanup.java) removes expired challenges and grants every ten minutes. Validation checks expiry at use time.

Migrations V1 through V4 cover accounts and challenges, Spring Session, the Spring Authorization Server schema and the managed application registry. V5 replaces the original role constraints, invalidates old setup keys and renames the setup table. Preserve the checksums of every migration already applied. Pending browser requests, sessions, roles and signing keys survive an ordinary restart. Treat the database as sensitive. Spring's authorization and session tables hold live credentials and serialized state. [Backups](DEPLOYMENT.md#backup-and-recovery) exclude transient rows.

The target is a single Spring Boot instance. Bucket4j uses bounded in-memory rate limits keyed by digest, including per-address and per-account checks. Limits reset on restart. [EmailService](../server/src/main/java/me/chetqn/auth/service/EmailService.java) submits mail to a bounded local executor after commit. [Templates](../server/src/main/resources/templates/) supply HTML and plain text alternatives with a CID-embedded monogram, a configured expiry and no remote images. The verification code stays out of the subject and the API. Only the email challenge includes the resend and expiry timestamps. A delivery failure requires a resend. Horizontal scaling would require coordinated limits and mail delivery. Health checks exclude SMTP, so verify delivery separately.
