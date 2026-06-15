# Wallet Final Certification

**Thread:** AF — Final Wallet + Subscription Certification (Part 1)
**Date:** 2026-06-12
**Predecessors:** `WALLET_AUTHORITY_CERTIFICATION.md` (audit), `WALLET_MULTI_INSTANCE_REMEDIATION_REPORT.md` (THREAD AD remediation)

---

## 1. Architecture

The wallet balance authority is a layered design:

```
WalletService (apps/api/src/modules/wallet/wallet.service.ts)
  │  optional @Inject(WALLET_DURABLE_BALANCE_STORE)
  ▼
WalletDurableBalanceStore (interface)
  ├─ PrismaWalletDurableBalanceStore   ← production (Postgres)
  └─ InMemoryWalletDurableBalanceStore ← fallback / test reference model
```

- **When the durable store is bound** (Prisma available — `wallet.module.ts` factory), every balance mutation is decided inside a serialized, durable critical section: read balance → check sufficiency → compute next → commit balance + idempotency marker, atomically per wallet.
- **When unbound**, `WalletService` falls back to the legacy single-instance in-memory authority. This is safe only for one writer and is explicitly documented at the binding site.

### Concurrency contract (production binding)

Per `PrismaWalletDurableBalanceStore.applyMutation`:

1. **Fail-closed:** refuses to run (`throws`) when the client cannot open a transaction — no silent race window.
2. **Cross-instance serialization:** `SELECT pg_advisory_xact_lock(hashtext(walletKey))` inside the transaction. Two API instances mutating the same wallet are serialized by Postgres regardless of which pod they run on.
3. **CAS / versioning:** `Wallet.balanceVersion` increments on every committed mutation; the new balance and version are written together under the held lock.
4. **Idempotency:** a `WalletBalanceMutation` row (unique `businessKey`) is written in the same transaction. A replayed businessKey returns the recorded result (`replayed: true`) without re-applying. Rejections (insufficient funds) are NOT cached, so a later top-up + retry of the same businessKey can succeed.
5. **Non-negativity:** enforced at the authority — a debit that would go negative is rejected with `insufficient_funds`, with no state mutation.

## 2. Schema

Added in this thread (previously missing — the gap that blocked certification):

```prisma
model Wallet {
  ...
  balanceVersion Int @default(0)   // optimistic-concurrency token
}

model WalletBalanceMutation {
  id           String   @id @default(uuid())
  businessKey  String   @unique
  walletKey    String
  direction    String
  amount       Decimal  @db.Decimal(20, 2)
  balanceAfter Decimal  @db.Decimal(20, 2)
  version      Int
  createdAt    DateTime @default(now())

  @@index([walletKey, createdAt])
}
```

`prisma validate` passes against the full schema.

## 3. Migrations

| Migration | Contents |
|---|---|
| `20260612090000_wallet_balance_authority` | `ALTER TABLE "Wallet" ADD COLUMN "balanceVersion" INTEGER NOT NULL DEFAULT 0`; `CREATE TABLE "WalletBalanceMutation"` with unique `businessKey` and `(walletKey, createdAt)` index. |

Backfill semantics: existing wallets start at version 0; the first durable mutation moves them to 1. No data rewrite required.

## 4. Hydration / restart recovery

- `WalletService.hydrateFromPrisma()` (invoked `onModuleInit`) rebuilds in-memory ledger, balances, settlements, and payouts from Postgres rows. The durable store does **not** depend on hydration: it reads `Wallet.availableBalance`/`balanceVersion` directly from the row inside each transaction, so a cold-started pod is immediately consistent.
- Replay recovery: a restarted pod that re-issues a mutation with a previously applied businessKey receives the recorded result from the `WalletBalanceMutation` marker — verified by test (below) and by the pre-existing `wallet-multi-instance.spec.ts` restart scenario.

## 5. Test matrix

| Concern | Spec | Result |
|---|---|---|
| Concurrent credits, no lost update | `wallet-multi-instance.spec.ts` | ✅ |
| Concurrent debit race — exactly one wins, no negative balance | `wallet-multi-instance.spec.ts` | ✅ |
| Concurrent payout race — one funded, one rejected | `wallet-multi-instance.spec.ts` | ✅ |
| Replay after restart — no double-apply across fresh instance | `wallet-multi-instance.spec.ts` | ✅ |
| Durable-store authority across partial per-instance ledgers | `wallet-multi-instance.spec.ts` | ✅ |
| Hydration from durable Prisma rows (ledger/balances/settlements/payouts) | `wallet-persistence-readback.spec.ts` | ✅ |
| businessKey uniqueness prevents duplicate durable settlements | `wallet-persistence-readback.spec.ts` | ✅ |
| Reconciliation reports durable balance drift | `wallet-persistence-readback.spec.ts` | ✅ |
| **NEW** Prisma binding fails closed without `$transaction` | `wallet-durable-balance-prisma-binding.spec.ts` | ✅ |
| **NEW** Advisory lock taken on wallet key; version-incrementing commit | `wallet-durable-balance-prisma-binding.spec.ts` | ✅ |
| **NEW** businessKey replay returns original result, no double-credit | `wallet-durable-balance-prisma-binding.spec.ts` | ✅ |
| **NEW** Insufficient funds: no balance/version/marker mutation; retry after top-up succeeds | `wallet-durable-balance-prisma-binding.spec.ts` | ✅ |
| **NEW** `readBalance`/`snapshot` expose the durable version token | `wallet-durable-balance-prisma-binding.spec.ts` | ✅ |

Full suite: **255/255 pass** (`npm run check:api:direct`). Typecheck: **clean** (`npm --workspace apps/api run typecheck`).

## 6. Remaining risks

1. **Prisma binding exercised against a fake client, not live Postgres.** The advisory-lock/CAS contract is verified structurally (correct SQL issued, correct transaction shape) and behaviorally via the in-memory reference model. A staging soak against real Postgres with ≥2 API instances remains the last live gate (`docker-compose.certification.yml` exists for this purpose).
2. **Legacy in-memory fallback still exists.** If Prisma is unavailable at boot the service silently degrades to single-writer semantics. Acceptable for dev; production deployments MUST have `DATABASE_URL` set, and `render.yaml` `numInstances: 2` is only safe with the durable store bound. Consider a production assert that refuses multi-instance boot without the store.
3. **`hashtext()` lock-key collisions** are theoretically possible (32-bit hash). A collision serializes two unrelated wallets — a liveness (throughput) concern, never a correctness one.
4. **WalletBalanceMutation growth** is unbounded; an archival/retention job should eventually prune applied markers older than the reconciliation horizon.

## 7. Production readiness score

| Dimension | Score |
|---|---|
| Correctness under single instance | 10/10 |
| Multi-instance safety (with store bound) | 9/10 (live Postgres soak pending) |
| Restart / replay recovery | 9/10 |
| Idempotency | 10/10 |
| Schema/migration completeness | 10/10 |
| Observability (runtime events, audit, outbox) | 9/10 |

**Overall: 9.2/10 — CERTIFIED for production with the durable store bound, conditional on a staging soak against live Postgres before raising traffic.**
