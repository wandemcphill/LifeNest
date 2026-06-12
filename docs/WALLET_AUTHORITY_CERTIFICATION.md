# Wallet Authority Certification

**Thread:** AM — Wallet Authority Certification
**Mode:** Audit only. No code, tests, schemas, or configs were modified.
**Authority:** Source code in the current canonical tree (`LifeNestOmegaMerged`).
**Date:** 2026-06-12

**Files inspected (primary sources):**
- `apps/api/src/modules/wallet/wallet.service.ts` (2,821 lines, full)
- `apps/api/src/modules/payments/payment.service.ts` (2,899 lines, full)
- `apps/api/src/database/prisma/schema.prisma` (`Wallet`, `LedgerEntry`, `Payout` models)
- `render.yaml`
- Grep sweeps for locking / concurrency primitives across `apps/api/src/modules/wallet`

---

# Executive Summary

The wallet system is **HYBRID**, and the two halves of that hybrid have *different* authorities:

- **Durability & idempotency layer → DATABASE AUTHORITATIVE.** Ledger entries, settlements, and payouts are persisted to Postgres with `@unique` constraints on `reference`, `idempotencyKey`, and `businessKey` (`schema.prisma:1006-1008`). Webhook-driven settlement is serialized cross-instance by a DB lease claim. Full wallet state is reconstructable from the database on cold restart.
- **Balance-arithmetic & payout-authorization layer → MEMORY AUTHORITATIVE.** New balances and the hash chain are computed from a **per-process in-memory `balances` Map and `ledger[]` array** (`wallet.service.ts:278-279, 1326-1364`). There is **no DB row lock, no `SELECT … FOR UPDATE`, no version column, no optimistic concurrency, and no distributed lock** guarding balance computation (grep: zero matches in the wallet module; `schema.prisma` `Wallet` has no version field).

Because the balance-arithmetic layer is memory-authoritative and the platform ships **`numInstances: 2`** for the API web tier (`render.yaml:96`), the system is **UNSAFE FOR MULTI-INSTANCE as currently deployed**. On a **single** writer it is correct, durable, and self-verifying (hash-chain + integrity assertions). The defect is purely one of horizontal-scale coordination.

**Headline verdict: HYBRID architecture → UNSAFE FOR MULTI-INSTANCE as deployed.**
**Confidence: 95 / 100.**

---

# Source Of Truth

There are two systems of record, by concern:

| Concern | System of truth | Evidence |
|---|---|---|
| What entries exist / idempotency / replay | **Postgres** (`LedgerEntry`, `Payout`, `paymentWebhookReceipt`) | `schema.prisma:1006-1008` unique `reference`/`idempotencyKey`/`businessKey`; webhook inbox lease `payment.service.ts:942-1099` |
| Current numeric balance (runtime) | **In-process memory** (`balances` Map) | `wallet.service.ts:279, 1326-1335, 1385-1389` |
| Hash-chain position / `previousHash` | **In-process memory** (`ledger[]`) | `wallet.service.ts:278, 1341-1343` |
| Durable balance mirror | **Postgres** (`Wallet.availableBalance`), last-writer-wins | `wallet.service.ts:2169-2179`; `schema.prisma:987` |

The durable ledger is the authoritative *record*; the in-memory balance is the authoritative *calculator*. The DB `Wallet.availableBalance` is a **denormalized mirror**, overwritten with whatever value the writing process computed.

---

# Balance Authority

**Where balances are computed:** in memory, before any DB interaction.
```
appendEntry()  → getBalanceRecord(accountId, type, currency)   // reads in-memory balances Map
               → balanceAfter = currentBalance ± amount        // wallet.service.ts:1326-1335
               → if (balanceAfter < 0) throw                    // :1337-1339  (uses local memory)
               → ledger.push(entry); balances.set(...)          // :1364-1371  (mutates local memory)
               → persistLedgerEntry(entry)                       // writes precomputed balanceAfter
```

**Where balances are stored:** `Wallet.availableBalance Decimal(20,2)` (`schema.prisma:987`), written via `upsert` with `availableBalance: entry.balanceAfter` (`wallet.service.ts:2169-2179`). The value is **supplied by the caller**, not computed or checked by the database.

**Where balances are read from at runtime:** the in-memory `balances` Map (`getBalanceRecord`, `wallet.service.ts:1379-1398`). `requestPayout` reads the **in-memory** balance for its insufficient-funds decision (`:903-905`). `getWallet` returns the in-memory balance (`:1147-1160`).

**Concurrency control on balance writes:** **NONE.**
- No `version` column on `Wallet` (`schema.prisma:981-1000`).
- No `SELECT … FOR UPDATE` / isolation level / serializable transaction (grep: the only `$transaction` calls — `wallet.service.ts:2222-2223, 2297-2298` — wrap an `upsert` of an **already-computed** value).
- No Redis lock/lease/mutex in the wallet module (grep `DistributedLease|acquire|lease|withLock` → no matches).

**Conclusion: balance authority is MEMORY-AUTHORITATIVE with a last-writer-wins DB mirror.**

---

# Ledger Authority

1. **Is the ledger authoritative?** Yes, as the durable record. Each `LedgerEntry` persists `reference` (unique), `businessKey` (unique), `entryHash`, `previousHash`, `runningBalance`, and a full `durableWalletLedger` metadata payload (`wallet.service.ts:2148-2202`; `schema.prisma:1002-1008`).
2. **Is the ledger reconstructable?** Yes. `hydrateFromPrisma` rebuilds `ledger[]` from `ledgerEntry.findMany({orderBy:{createdAt:'asc'}})`, then rebuilds balances, settlements, payouts, and escrow-fee indexes (`wallet.service.ts:1644-1725, 1788-1941`).
3. **Can balances be rebuilt entirely from DB?** Yes. Wallet rows seed balances (`hydrateWalletRows`, `:1766-1786`); ledger `runningBalance`/`durableWalletLedger` reseed the chain (`:1788-1896`); `reconcileLedgerBalances` can replay and compare stored vs replayed (`:1184-1299`).
4. **Is DB sufficient after a complete restart?** Yes, on a single instance — full state recovers, hash chain is restored from `entryHash`/`previousHash` + metadata. **Fail-safe:** if the persisted entries are mutually inconsistent (e.g. from prior multi-instance divergence), `findLedgerIntegrityFailures` (`:1564-1621`) flags it and `assertLedgerIntegrity` **throws on the next operation**, converting silent corruption into a loud halt rather than continued mis-accounting.

**Conclusion: ledger authority is DATABASE-AUTHORITATIVE and fully reconstructable.**

---

# Multi-Instance Analysis

Model: API-1 + API-2, shared Postgres + Redis. Each node holds an **independent** in-memory `balances`/`ledger`, hydrated only at boot. There is **no cross-node cache invalidation** — `publishWalletRealtime` (`wallet.service.ts:2670-2703`) emits *events*, it does not synchronize the other node's balance state.

Scenario walk-through (wallet = ₦10,000):

| Step | Mechanism | Cross-node effect |
|---|---|---|
| 1. Baseline ₦10,000 | both nodes hydrate to 10,000 at boot | consistent only at boot |
| 2. API-1 settlement | API-1 computes from its local 10,000, persists, sets local | API-2's memory still says 10,000 (stale) |
| 3. API-2 payout | `requestPayout` checks API-2's **stale** local balance (`:903-905`) | may authorize a payout that should be rejected → **over-withdrawal** |
| 4. API-1 refund | reverses against API-1 local balance only | API-2 unaware |
| 5. API-2 chargeback | reverses against API-2 local balance only | both nodes upsert `availableBalance` → **last-writer-wins clobber** |

Divergence sources:
- **Balance divergence:** two nodes write different `availableBalance` values; the last `upsert` wins with no merge (`:2169-2179`).
- **Ledger divergence:** `previousHash`/`sequence` are computed from each node's local chain (`:1341-1343`); concurrent entries with different `businessKey`s **both insert** (the unique constraint only blocks *same*-key replays), producing a forked chain.
- **Payout-decision divergence:** insufficient-funds check reads stale local memory → cross-node **double-spend** risk.

| Property | Classification | Evidence / reasoning |
|---|---|---|
| Final balance consistency | **FAIL** | last-writer-wins mirror, no reconciling read or version guard |
| Race conditions | **FAIL** | no lock/version/serializable tx on balance computation |
| Replay risks (same event) | **SAFE** | webhook inbox DB lease serializes same-event processing (`payment.service.ts:942-1099`); `businessKey`/`reference`/`idempotencyKey` unique (`schema.prisma:1006-1008`) |
| Double-spend (different ops, same account, two nodes) | **FAIL** | payout authorization reads stale in-memory balance (`:903-905`); negative-balance guard also memory-local (`:1337-1339`) |

> Nuance: **same-event** replay is genuinely SAFE — the webhook inbox lease ensures only one node applies a given provider event, and `persistLedgerEntry` short-circuits on an existing `businessKey` (`:2130-2135`). The failure mode is **distinct concurrent operations on the same account across nodes**, which nothing serializes.

---

# Horizontal Scale Readiness

| Question | Answer | Evidence |
|---|---|---|
| Distributed locks around wallet writes? | **No** | grep `lease|lock|mutex|acquire|FOR UPDATE|version` in wallet module → no matches; Redis `distributed-lease`/`scheduler-owner` services exist but are **not** referenced by wallet/payment settlement |
| Redis usage | Queues / rate-limit only | `render.yaml` `AUTH_RATE_LIMIT_BACKEND=redis`, BullMQ prefix; not a wallet coordinator |
| Deployment topology | API web **2 instances**, worker **2**, scheduler **1** | `render.yaml:96, 124, 155` |
| Production environment block | **Absent** | `render.yaml` defines only a `staging` environment |
| Maximum safe API instance count for wallet correctness | **1** | balance arithmetic + hash chain are per-process authoritative with no coordination |
| Are 2 instances safe? | **No** | current config ships 2; concurrent wallet writes diverge |
| Survives autoscaling? | **No** | more instances → more uncoordinated writers → more divergence |

**The current `numInstances: 2` web tier is the exact condition under which wallet correctness breaks.** Wallet write paths (webhook settlement, manual credit, withdrawal, payout request/transition) are ordinary Nest providers instantiated on every API instance; nothing pins them to a single writer.

---

# Risk Matrix

| Risk | Likelihood (as deployed) | Impact | Severity | Detection |
|---|---|---|---|---|
| Balance clobber (last-writer-wins) | High under concurrency | Incorrect customer/creator/platform balances | **Critical** | `reconcileLedgerBalances` detects post-hoc; not prevented |
| Ledger hash-chain fork | Medium–High | Integrity assertion halts wallet ops after restart | **High** | `assertLedgerIntegrity` throws (fail-safe) |
| Cross-node double-spend on payout | Medium | Over-withdrawal beyond true balance | **High** | none at decision time (stale read) |
| Same-event webhook replay | Low | — | **Safe** | DB lease + unique `businessKey` |
| Single-instance correctness | — | Correct & durable | **Safe** | hash chain + integrity checks |
| Cold-restart recovery (1 node) | — | Full state rebuilt | **Safe** | `hydrateFromPrisma` |

---

# Final Verdict

## Primary classification: **HYBRID**

- **Database-authoritative** for durability, idempotency, replay protection, and reconstructability (unique `reference`/`idempotencyKey`/`businessKey`; webhook inbox lease; full hydration).
- **Memory-authoritative** for balance arithmetic, the hash chain, and payout authorization (per-process `balances` Map / `ledger[]`; no DB concurrency control).

## Operational verdict (go/no-go): **UNSAFE FOR MULTI-INSTANCE (as currently deployed)**

The hybrid is **safe and correct on exactly one writer**, but `render.yaml` ships **2 API instances** with **no distributed lock, no balance version column, and no serializable transaction**. Under that topology the system can produce divergent balances, forked ledger chains, and stale-balance over-withdrawals. The integrity checks turn silent corruption into a loud halt on restart, but they do not prevent the corruption.

**If a single label must be chosen for the certification gate, it is: UNSAFE FOR MULTI-INSTANCE — because the architecture is HYBRID but is deployed beyond its safe single-writer bound.**

Safe-operating envelope (current code, no changes): **API web tier = 1 instance** for wallet write correctness, OR confine all wallet-mutating paths to the single-instance scheduler role. Neither is the case today.

## Confidence: **95 / 100**

Basis: both wallet and payment services read in full; absence of locks/versioning confirmed by grep and by direct schema inspection (`Wallet` has no version field; only identity uniqueness); deployment instance count read directly from `render.yaml`. The 5-point reservation reflects that runtime request-routing (whether any wallet write is, in practice, pinned to a single instance by an out-of-band mechanism) was not observed in code and is assumed to follow the default Nest-on-every-instance model.
