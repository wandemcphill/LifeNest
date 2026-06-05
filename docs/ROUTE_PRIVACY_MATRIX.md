# LifeNest Route Privacy Matrix

Date: 2026-05-27
Status: Active source-of-truth for API hardening - Phase 1 baseline recorded

## Phase 1 Baseline

- Public REST routes are now served under the canonical `/api` prefix.
- `GlobalAuthGuard`, `RolesGuard`, and `ConsentGuard` are registered globally; non-`@Public()` HTTP routes require JWT authentication by default.
- Auth bootstrap endpoints are explicitly public, registration forces `role: 'user'`, and auth sessions persist through Prisma-backed users, refresh tokens, OTP challenges, and device sessions.
- Generic consent and PHI storage primitives exist, but they do not approve NextGen, parent/guardian, crisis, clinical, prescription, direct-message, or regulated-product behavior.
- Wallet and payment services mirror key ledger/payment objects to Prisma; payment observability and reconciliation are admin/moderator scoped, payment intents stamp ownership from `@CurrentUser()`, and transaction detail is owner/admin scoped. Wallet settlement and payout transition routes still need narrower splits before production.
- Resource ownership can be declared with `@ResourceOwner({ params, body, query })` and enforced by `ResourceOwnerGuard`; legacy wallet ownership still uses the default `userId/accountId/ownerId` sources.

## Classification Rules

| Class | Meaning | Required control |
| --- | --- | --- |
| Public bootstrap | Login, registration, token refresh, limited public discovery. | Explicit DTOs, rate limits, no privileged self-assignment, generic errors. |
| Member-owned | Wallet, profile, sessions, notifications, recommendations, orders, messages. | JWT plus ownership check from `@CurrentUser()` or equivalent request-user ownership guard; caller-supplied `userId` should be ignored or rejected unless the route is admin/moderator scoped. |
| Moderator/admin | Audit, security signals, verification reviews, moderation queues, payment observability, analytics exports. | JWT plus `@Roles('admin', 'moderator')` or narrower role group. |
| Clinical/trust | Professional, pharmacy, lab, prescription, consultation review surfaces. | Role scope, redaction mapper, audit log, consent gate where required, and review-gated copy. |
| Worker/provider | Webhooks, queue callbacks, transcoding, push delivery. | Provider signature or worker credential, idempotency key, no user-controlled delivery state. |

## Current Guarded Surfaces

| Surface | State |
| --- | --- |
| `POST /api/auth/register` | Public bootstrap; always creates `user`, no public role assignment. |
| `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/auth/otp/*` | Public bootstrap endpoints; refresh/logout operate on opaque refresh tokens. |
| `GET /api/auth/users/:userId/sessions`, `POST /api/auth/users/:userId/sessions/revoke` | Current user or admin/moderator session management. |
| `GET /api/users` | Admin/moderator scoped profile listing. |
| `GET/PATCH/POST /api/users/:id/**` | `ResourceOwnerGuard` with `@ResourceOwner({ params: ['id'] })`; current user or admin/moderator only. |
| `GET /api/recommendations/**` | Personalized context is sourced from `@CurrentUser()`; `query.userId` is not trusted for cross-user personalization. |
| `GET /api/audit/**` | Admin/moderator guarded; backing audit store is still local memory. |
| `GET /api/security/**` | Admin/moderator guarded; rate-limit and security signal stores are still local memory. |
| `POST /api/search/index` | Admin/moderator guarded. |
| `GET/POST /api/wallets/**` | JWT plus `ResourceOwnerGuard`; settlement, credit, withdrawal, payout, and reconciliation routes still need finer owner/admin/worker splits. |
| `POST /api/payments/webhooks/:provider` | Public provider callback; signature verification is enforced when provider secret env vars are configured, and webhook receipts are idempotency-tracked. |
| `GET /api/payments/transactions`, `GET /api/payments/webhook-receipts/**`, `GET/POST /api/payments/reconciliation-reports/**` | Admin/moderator guarded payment observability and reconciliation. |
| `POST /api/payments/intents` | JWT guarded; request metadata `userId` is overwritten from `@CurrentUser()` for ownership. |
| `GET /api/payments/:reference` | JWT guarded owner/admin route; owner is read from stamped transaction metadata, unowned transactions are admin/moderator only. |
| `POST /api/payments/split-preview` | JWT guarded utility route; returns the canonical 40/60 split preview only. |

## Release-Blocking Gaps

| Surface | Required next control |
| --- | --- |
| Wallet account and ledger routes | Confirm whether `:accountId` is a user id or wallet id, then split owned wallet reads from admin/worker settlement, credit, withdrawal, payout transition, and reconciliation routes. |
| User mutation routes | Continue expanding `@ResourceOwner(...)` or source-only `@CurrentUser()` checks to remaining member-owned paths. |
| Payment split preview | Decide whether this remains a member utility route or moves to an admin/operator-only route before public launch. |
| Verification review routes | Reviewer actions and verification record reads are admin/moderator scoped; submit routes stamp `submittedBy` from `@CurrentUser()` and return submitter-safe DTOs without evidence or notes. |
| Medical professional/pharmacy detail | Non-reviewer DTOs omit license artifacts, evidence, internal notes, reviewer IDs, rejection/suspension reasons, and pharmacy license identifiers; professional onboarding stamps `userId` from `@CurrentUser()`. |
| Notifications delivery transitions | Worker-only delivery/failed transitions; users may mark read only for owned notifications. |
| Analytics exports | Aggregate privacy thresholds and admin/moderator guard. |
| Realtime gateways | Auth handshake and room entitlement recheck on connect/reconnect. |
| Queue callbacks and worker shims | Require worker credential or internal-only network path for replay processing, media transcoding, push delivery, and moderation event transitions. |
| Consent/PHI routes | Apply `@RequiresConsent(...)`, owner checks, PHI redaction, retention, and audit policy before exposing any clinical, NextGen, parent/guardian, or direct-message data. |

## DTO Redaction Rule

Public responses must omit:

- Email and phone unless the caller owns the record.
- Refresh token/session IDs unless the caller owns the session list.
- License numbers, evidence URLs, registration artifacts, reviewer IDs, review notes, raw metadata, provider payloads, encrypted PHI payloads, data key IDs, and consent audit details.
- NextGen, parent/guardian, crisis, prescription, and direct-message sensitive details unless a reviewed policy explicitly allows them.

## Current Source-Only Checks

- User profile routes use `ResourceOwnerGuard` with `params.id`.
- Recommendation routes source personalization from the authenticated user and ignore caller-supplied `userId`.
- Verification, pharmacy, and professional submission routes stamp submitter/owner IDs from the authenticated user instead of trusting request bodies.
- Medical review/index routes are admin/moderator scoped; non-reviewer professional and pharmacy DTOs are redacted at the controller boundary.
