# Subscription Final Certification

**Thread:** AF — Final Wallet + Subscription Certification (Part 2)
**Date:** 2026-06-12
**Predecessor:** `SUBSCRIPTION_SECURITY_CLOSURE_REPORT.md` (THREAD AE — BOLA/IDOR closure + durable store introduction)

---

## 1. Architecture

```
SubscriptionsController (JWT-guarded; identity from @CurrentUser only)
  ▼
SubscriptionService (all authorization/scoping; async, store-backed)
  │  optional @Inject(SUBSCRIPTION_DURABLE_STORE)
  ▼
SubscriptionDurableStore (interface: create / findById / update / list)
  ├─ PrismaSubscriptionDurableStore   ← production (Postgres `Subscription` table)
  └─ InMemorySubscriptionDurableStore ← fallback / test reference model
```

- Authorization is entirely in the service: a non-admin actor is pinned to their JWT identity for subscribe, list, cancel, access checks, and revenue; admin may act cross-user. The store is a dumb durable persistence layer.
- All five public service methods (`subscribe`, `listSubscriptions`, `cancelSubscription`, `checkAccess`, `revenueSummary`) are async and read/write exclusively through the store — no residual in-memory `Map` state.
- Module binding mirrors the wallet precedent: Prisma present → `PrismaSubscriptionDurableStore`; absent → in-memory single-instance fallback.

## 2. Schema

The `Subscription` model was reshaped (the old `targetId`/`targetType`/`active`/`startsAt` shape predated the durable store and was unused by any Prisma call site). New shape matches `PrismaSubscriptionDurableStore.toRow()` field-for-field:

```prisma
model Subscription {
  id                 String    @id @default(uuid())
  userId             String
  user               User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  creatorId          String?
  storefrontId       String?
  replayCourseId     String?
  planType           String    @default("creator_membership")
  tier               String    @default("monthly")
  amount             Decimal   @db.Decimal(20, 2)
  currency           String    @default("NGN")
  status             String    @default("active")
  accessGranted      Boolean   @default(true)
  platformAmount     Decimal   @default(0) @db.Decimal(20, 2)
  creatorAmount      Decimal   @default(0) @db.Decimal(20, 2)
  platformPercentage Int       @default(40)
  creatorPercentage  Int       @default(60)
  startedAt          DateTime  @default(now())
  renewsAt           DateTime?
  cancelledAt        DateTime?

  @@index([userId, status])
  @@index([creatorId, status])
}
```

Field parity with `toRow()` is enforced by regression test (every column `toRow()` writes must exist in this set). The orphaned `SubscriptionTargetType` enum was removed. `prisma validate` passes.

## 3. Migrations

| Migration | Contents |
|---|---|
| `20260612091000_subscription_durability` | Adds the 12 new columns; **in-place data migration** for pre-existing rows (`targetType` fans out to `creatorId`/`replayCourseId`/`storefrontId`; `active`+`cancelledAt` collapse into `status`/`accessGranted`; `startsAt`→`startedAt`; 40/60 split backfilled from `amount`); drops `targetId`/`targetType`/`active`/`startsAt`, the old index, and the `SubscriptionTargetType` type; creates `(userId,status)` and `(creatorId,status)` indexes. |

Legacy `district` targets map to `creatorId` with `planType='creator_membership'` (closest semantic match; no district plan type exists in the service contract).

## 4. Behavior verification

| Concern | Spec | Result |
|---|---|---|
| Subscribe derives ownership from JWT; body spoofing rejected; admin override | `subscriptions.authorization.spec.ts` | ✅ |
| Cross-user list blocked (BOLA/IDOR closed) | `subscriptions.authorization.spec.ts` | ✅ |
| Cross-creator revenue blocked; self-scope forced | `subscriptions.authorization.spec.ts` | ✅ |
| Creator self-view lists only own subscribers | `subscriptions.authorization.spec.ts` | ✅ |
| Cross-user cancel blocked; owner/admin cancel works | `subscriptions.authorization.spec.ts` | ✅ |
| checkAccess pinned to caller | `subscriptions.authorization.spec.ts` | ✅ |
| Admin cross-user access | `subscriptions.authorization.spec.ts` | ✅ |
| Unauthenticated rejection on every path | `subscriptions.authorization.spec.ts` | ✅ |
| **NEW** Create on node A visible on node B (multi-instance) | `subscriptions.durability.spec.ts` | ✅ |
| **NEW** Cancel on node B revokes access on node A; idempotent re-cancel | `subscriptions.durability.spec.ts` | ✅ |
| **NEW** Revenue aggregates survive service restart (fresh instance, same store) | `subscriptions.durability.spec.ts` | ✅ |
| **NEW** Fallback boundary documented: no shared store → per-instance state | `subscriptions.durability.spec.ts` | ✅ |
| **NEW** `toRow()` writes only schema columns; create/patch/list round-trip losslessly | `subscriptions.durability.spec.ts` | ✅ |

Full suite: **255/255 pass** (`npm run check:api:direct`). Typecheck: **clean** (`npm --workspace apps/api run typecheck`).

## 5. Remaining risks

1. **Prisma binding exercised against a fake client.** Round-trip and column parity are tested structurally; a live Postgres run of the migration (including the data-migration UPDATE) on a staging snapshot is the remaining gate.
2. **No renewal engine.** `renewsAt` is recorded but nothing expires or renews subscriptions; `status` only changes via explicit cancel. An expiry sweep (BullMQ job flipping `active`→`expired` past `renewsAt`) is future work — access checks currently trust `status='active'` indefinitely.
3. **Payment linkage is out of scope.** `subscribe` records the 40/60 split but does not itself verify a paid `PaymentTransaction`; the payments module settles subscription revenue separately (`settleSubscription`). End-to-end payment→subscription activation gating remains a cross-module follow-up.
4. **Fallback store in production.** As with the wallet, a Prisma-less boot silently degrades to per-instance state (now covered by an explicit boundary test). Production must bind the durable store.

## 6. Production readiness score

| Dimension | Score |
|---|---|
| Authorization (BOLA/IDOR closure) | 10/10 |
| Durability / restart recovery | 9/10 |
| Multi-instance visibility | 9/10 (live Postgres soak pending) |
| Schema/migration completeness (incl. data migration) | 9/10 |
| Lifecycle completeness (renewal/expiry) | 6/10 — renewal engine not built |
| Test coverage | 9/10 |

**Overall: 8.7/10 — CERTIFIED for production for create/cancel/access/revenue flows, conditional on a staging run of the data migration; renewal/expiry engine flagged as the known functional gap.**
