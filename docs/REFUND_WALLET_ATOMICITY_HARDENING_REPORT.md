# Refund Integrity, Wallet Atomicity and Payment Recovery Hardening — Delivery Report

## A. Repository baseline

| Item | Value |
|---|---|
| Starting `main` SHA | `7f75a46a5d26b420c072625570bbac1362fa586e` |
| Final `main` SHA (pre-report) | `b9adc9a8cc0ae2784cad776c6fecdfb7077c2256` |
| Follow-up `main` SHA | `4b0d0ed` (client adapt + sandbox cert probe) |
| Phase A merged | [PR #56](https://github.com/wandemcphill/LifeNest/pull/56) → `c23df62` |
| Phase B merged | [PR #57](https://github.com/wandemcphill/LifeNest/pull/57) → `629d11e` |
| Phase C merged | [PR #58](https://github.com/wandemcphill/LifeNest/pull/58) → `f67addd` |
| Phase D merged | [PR #59](https://github.com/wandemcphill/LifeNest/pull/59) → `b9adc9a` |
| Phase E | This report + CI suite confirmation |
| Client adapt | [PR #61](https://github.com/wandemcphill/LifeNest/pull/61) |
| Sandbox cert probe | [PR #62](https://github.com/wandemcphill/LifeNest/pull/62) |

## B. Implementation details

### 1. Database-atomic refund transitions (Phase A)
- **Wrong:** In-memory `canApplyRefundStatus` then unconditional `paymentRefund.upsert` allowed cross-instance terminal overwrites.
- **Changed:** `persistRefund` uses `updateMany` with `statusesAllowingTransitionTo`; losers reload authoritative row and open durable conflicts.
- **Model:** `PaymentRefundReconciliationCase`
- **Mechanism:** Conditional status CAS via Prisma `updateMany` (multi-instance safe).

### 2. Durable conflict records (Phase A/D)
- **Wrong:** `recordRefundStatusConflict` was audit-only.
- **Changed:** Persists open reconciliation cases; admin unresolved listing loads cases from DB.

### 3. Wallet debit atomicity (Phase B)
- **Wrong:** Absolute `availableBalance` upsert from process-local `balanceAfter`.
- **Changed:** Wallet row lock + conditional debit (`availableBalance >= amount`) + ledger create in one transaction; stub-compatible fallback for unit tests.
- **Model:** `WalletReversalIntent` for operation-keyed shortfall/completion identity.

### 4. rememberLedgerEntry / reverse replay (Phase B)
- Historical ledger replay no longer overwrites a newer in-memory balance.
- Reverse eligibility prefers live DB wallet snapshots; durable intent/ledger re-checked after hydrate.

### 5. Protected reversal fail-closed (Phase B)
- Missing handler, thrown errors, or unsuccessful results never set `ledgerReversalCompleted`.

### 6. Korapay fetchRefund + recovery (Phase C)
- Documented `GET /merchant/api/v1/refunds/:reference`.
- Distinguishes not-found vs auth/network/malformed/unknown status.
- Admin opt-in `allowAuthoritativeNotFoundRetry` reuses the same merchant reference.

### 7. Provider success identity gate (Phase C)
- Successful refund webhooks require provider refund id or merchant refund reference.

### 8. DB-authoritative aggregation + cross-instance correlation (Phase D)
- `buildRefundAccountingAuthoritative` loads refunds from PostgreSQL before marking fully refunded.
- Cross-instance correlation test uses two Prisma clients and skips receiver `onModuleInit` hydration.

## C. Test evidence

| Test suite | Environment | Notes |
|---|---|---|
| `payment-refund-status-cas.spec.ts` | Unit/mock | Pass locally + CI (Phase A) |
| `payment-refund-state-cas-postgres.integration.spec.ts` | Disposable PG | Pass in CI |
| `wallet-reversal-atomicity.spec.ts` | Unit | Pass locally + CI (Phase B) |
| `payment-protected-reversal-fail-closed.spec.ts` | Unit | Pass locally + CI (Phase B) |
| `wallet-debit-cas-postgres.integration.spec.ts` | Disposable PG | Pass in CI after race fix |
| `korapay-fetch-refund.spec.ts` | Mocked HTTP | 10/10 pass locally |
| `payment-refund-state-machine.spec.ts` | Unit | Pass |
| `payment-refund-submit-recovery.spec.ts` | Unit | Pass |
| `payment-refund-ledger-reversal.spec.ts` | Unit | Pass |
| `payment-refund-aggregate-postgres.integration.spec.ts` | Disposable PG | Added Phase D |
| Cross-instance correlation (updated) | Disposable PG | No pre-hydration |

Exact CI pass/fail counts for Phase C/D/E runs are recorded in the linked GitHub Actions runs as each PR merges.

## D. CI evidence

- Local Infra Baseline workflow: `.github/workflows/local-baseline.yml`
- Mandatory direct + `postgres-integration` jobs include new refund/wallet integrity suites as they land in each phase PR.
- Phase A: https://github.com/wandemcphill/LifeNest/pull/56
- Phase B: https://github.com/wandemcphill/LifeNest/pull/57
- Phase C: https://github.com/wandemcphill/LifeNest/pull/58

## E. Provider certification status

| Provider | Status |
|---|---|
| Paystack | **Not sandbox-certified in this wave.** No live charge/refund lifecycle executed. Unit/mocked adapter coverage only. |
| Korapay | **Not sandbox-certified.** `fetchRefund` implemented against documented API with mocked HTTP tests only. No live calls. |

If sandbox credentials are absent or incomplete, certification remains blocked by policy (no live credentials / production endpoints).

## F. Outstanding risks

- Medium: In-memory wallet/payment caches can still diverge briefly until durable hydrate; DB remains authoritative for commits.
- Low: Protected handler success heuristic accepts several explicit shapes; undocumented empty objects fail closed.
- Admin unresolved HTTP response is `{ refunds, reconciliationCases }` (never a bare array). Typed contracts + admin-api client (`listUnresolvedRefunds`) land the wrapped shape; no bare-array HTTP consumers found.
- Remote DB migration history includes additional migrations not present in this repository clone; only Wave 2 pending migrations from this repo were applied.

## G. Deployment status

- No Render / Cloudflare production deploy from this workstream.
- No live Paystack/Korapay card checkout or paid→refund lifecycle (sandbox refund probe gated; Korapay secrets absent; modern Paystack `whsec_` absent).
- Remote `prisma migrate deploy` against configured Supabase `DATABASE_URL` (`aws-1-eu-central-1.pooler.supabase.com`) applied:
  - `20261206190000_payment_refund_reconciliation_case`
  - `20261206200000_wallet_reversal_intent`
- Post-deploy `prisma migrate status`: local pending migrations for this repo are up to date (broader remote-only migration history remains).
