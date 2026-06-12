# Subscription Security Closure Report

**Thread:** AN — Subscription Security Closure
**Date:** 2026-06-12
**Outcome:** BOLA/IDOR **eliminated**. All subscription read/write paths now derive identity from JWT claims and enforce ownership + role.

---

## 1. Vulnerabilities Found (pre-fix)

The pre-fix controller (`subscriptions.controller.ts`) and service (`subscription.service.ts`) trusted client-supplied identities end-to-end. The global `GlobalAuthGuard` enforced *authentication* but **no object-level authorization**.

| # | Path | Weakness | Class |
|---|---|---|---|
| V1 | `GET /subscriptions?userId=` | `userId` taken from query and used as the sole filter — any authenticated user could read any user's subscriptions | **BOLA / IDOR** |
| V2 | `GET /subscriptions/revenue?creatorId=` | `creatorId` taken from query — any authenticated user could read any creator's revenue (gross/platform/creator amounts) | **Revenue exposure / IDOR** |
| V3 | `POST /subscriptions` | `userId` taken from body — a user could create subscriptions under another user's identity | **Identity spoofing** |
| V4 | `POST /subscriptions/:id/cancel` | No ownership check — any authenticated user could cancel anyone's subscription | **BOLA / IDOR** |
| V5 | `POST /subscriptions/access/check` | `userId` taken from body — entitlement probing for arbitrary users | **BOLA / info disclosure** |

Root cause: identity originated from `@Body()` / `@Query()` rather than JWT claims, and no ownership/role gate existed in the service.

---

## 2. Security Model Enforced

Identity is now sourced **only** from JWT claims via `@CurrentUser()` (`RequestUser`), never from body/query/params (admin endpoints may target other ids).

| Role | Subscriptions | Creator revenue / subscribers |
|---|---|---|
| Regular user | own only (`userId = actor.id`) | own creator account only |
| Creator | own only; self-view of own subscriber list (`creatorId = actor.id`) | own revenue only |
| Admin | all users | all creators (or aggregate) |

Enforcement rules (centralized in `SubscriptionService`):
- **No trust of client identity.** A non-admin explicitly supplying a foreign `userId`/`creatorId` receives `403 Forbidden`; when omitted, the field is pinned to `actor.id`.
- **Ownership on mutation.** `cancelSubscription` loads the row and rejects non-owners (non-admin).
- **Admin override.** Admins may target any `userId`/`creatorId`.
- **Authentication required.** A missing/empty actor yields `403` on every path (defense in depth behind the global guard).

---

## 3. Fixes Applied

### `apps/api/src/modules/subscriptions/subscriptions.controller.ts`
- Added explicit `@UseGuards(JwtAuthGuard)`.
- Every handler now injects `@CurrentUser() actor: RequestUser` and forwards it to the service.
- Removed all reliance on client-supplied identity as a trust source; query/body identities are now *requests* that the service validates against the JWT principal.

### `apps/api/src/modules/subscriptions/subscription.service.ts`
- Introduced `SubscriptionActor` and typed inputs (`SubscribeInput`, `SubscriptionListFilter`, `CheckAccessInput`).
- `subscribe(input, actor)` — pins `userId` to the principal; rejects foreign `userId` (non-admin); admin may specify.
- `listSubscriptions(filter, actor)` — `resolveListScope()` pins to the principal, supports creator self-view, rejects cross-user reads; admin unscoped.
- `cancelSubscription(id, actor)` — owner-or-admin ownership check.
- `checkAccess(input, actor)` — pins `userId` to the principal; rejects foreign probes.
- `revenueSummary(creatorId, actor)` — pins `creatorId` to the principal; rejects foreign creators; admin may query any/all.
- Added `assertActor()` (authentication) and `isAdmin()` (role) helpers using `normalizeAuthRole`.

No other modules call `SubscriptionService` (verified by grep), so the signature changes are contained.

---

## 4. Tests Added

`apps/api/test/subscriptions.authorization.spec.ts` (9 tests, project `node:test` harness):

1. `subscribe` derives ownership from JWT, rejects body spoofing, honors admin override.
2. A user **cannot** read another user's subscriptions (BOLA/IDOR closed).
3. A creator **cannot** read another creator's revenue.
4. Creator self-view lists only their own subscriber rows.
5. A user **cannot** cancel another user's subscription.
6. `checkAccess` is pinned to the caller; cross-user probing rejected.
7. **Admin** can access everything across users and creators.
8. Unauthenticated actor rejected on every path.

All assert ownership/role enforcement directly against the controller, proving identity comes from the actor, not the query/body.

---

## 5. Verification

```
npm --workspace apps/api run typecheck     →  PASS (tsc --noEmit, no errors)
node scripts/run-api-direct-tests.mjs      →  tests 240 | pass 240 | fail 0
```

The 9 new subscription authorization tests pass; the full pre-existing API direct-test suite (231 prior tests) remains green — zero regressions.

---

## Final Status

| Item | Status |
|---|---|
| userId trust paths | **Closed** (JWT-derived, validated) |
| creatorId trust paths | **Closed** (JWT-derived, validated) |
| BOLA / IDOR exposure | **Eliminated** |
| Revenue visibility exposure | **Closed** (own-creator-only; admin override) |
| Ownership enforcement | **Enforced** (read, cancel, access, revenue) |
| Role enforcement + admin override | **Enforced** |
| Typecheck | **PASS** |
| Tests | **240 / 240 pass** |

**Files changed**
- `apps/api/src/modules/subscriptions/subscriptions.controller.ts`
- `apps/api/src/modules/subscriptions/subscription.service.ts`
- `apps/api/test/subscriptions.authorization.spec.ts` (new)
- `docs/SUBSCRIPTION_SECURITY_CLOSURE_REPORT.md` (new)

**Remaining blockers:** none for subscription authorization.

**Note (out of scope, pre-existing):** subscription state remains an in-memory `Map` with no Prisma persistence — ephemeral and per-replica divergent (see `WALLET_AUTHORITY_CERTIFICATION.md` for the analogous multi-instance pattern). This is a durability concern, not an authorization one, and does not affect the BOLA/IDOR closure.
