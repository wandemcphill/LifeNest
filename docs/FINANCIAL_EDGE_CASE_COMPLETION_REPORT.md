# Financial Edge Case Completion Report

Date: 2026-06-05

## Executive Status

Financial edge-case runtime closure is implemented for wallet top-up refunds, direct settlement reversals, protected escrow reversals, payout paid-state hardening, and manual wallet idempotency at controller entry points.

Updated certification posture: **90+/100 target met for runtime accounting paths covered here**, with remaining launch dependency on real payout provider transfer execution and unrelated direct-test harness failures.

No escrow/payment split math was changed.

## Files Changed

- `apps/api/src/modules/wallet/wallet.service.ts`
- `apps/api/src/modules/wallet/controllers/wallet.controller.ts`
- `apps/api/src/modules/payments/payment.service.ts`
- `apps/api/src/modules/protected-transactions/protected-transactions.service.ts`
- `apps/api/test/payment-provider-integration.spec.ts`
- `apps/api/test/protected-transactions.escrow.spec.ts`
- `docs/FINANCIAL_EDGE_CASE_COMPLETION_REPORT.md`

## Runtime Fixes Implemented

### Refund Accounting

- Added wallet debit/reversal primitives:
  - `recordDebit`
  - `reverseCredit`
  - `reverseSettlement`
  - `reverseEscrowProtectionFee`
- Wallet top-up refund webhooks now create refund debit entries against the credited wallet.
- Replays use deterministic reversal references and same-process reversal result markers.
- Shortfalls are reported without forcing negative balances.

### Chargeback Accounting

- Payment webhooks normalized to `reversed` now trigger reversal accounting.
- Direct consultation/order/subscription/room/tip settlement reversals debit platform and recipient settlement entries where funds are available.
- Recipient/provider shortfalls are surfaced as reversal shortfall amounts instead of corrupting balances.
- Delayed replay protection prevents a later chargeback replay from consuming newly credited funds after a shortfall marker exists.

### Escrow Refund Accounting

- Protected payment reversal handler added.
- Released escrow chargebacks/refunds reverse:
  - principal settlement split
  - escrow protection fee
  - protected transaction status to `refunded`
- Unreleased escrow refunds move to `refunded` without wallet settlement reversal because no recipient wallet settlement has occurred.
- Dispute `resolved_refunded` and `resolved_split` now perform released-escrow wallet reversal where applicable instead of only setting `accountingRequired`.

### Payment State Machine Hardening

- Existing monotonic state protections remain in place:
  - `paid -> failed` ignored
  - `refunded -> paid` ignored
  - `reversed -> paid` ignored
- Reversal accounting runs only for incoming refund/reversal lineage and terminal reversed/refunded transaction state.

### Payout Execution Review

- Payouts can no longer transition to `paid` without a provider execution reference.
- This prevents fake paid payouts while provider transfer execution is not fully wired.
- Real transfer execution remains a provider/account integration handoff, not faked in runtime code.

### Wallet Idempotency

Controller-level idempotency is now required for:

- manual wallet credits
- wallet withdrawals
- payout requests

Accepted request fields:

- `reference`
- `idempotencyKey`

Service-level replay behavior remains backward-compatible for internal callers.

### Wallet Transfer Decision

Decision: **B. Wallet transfer support remains explicitly unsupported.**

Rationale:

- No safe transfer route or product contract exists.
- Transfers would require dual-sided debit/credit ledger orchestration, authorization policy, reversal handling, and fraud controls.
- Leaving transfers absent is safer than introducing undefined money movement.

## Validation

Passed:

- `npm --workspace apps/api run typecheck`
- Focused direct financial spec:
  - `payment-provider-integration.spec.ts`
  - 9 tests passed
- Focused direct protected escrow spec:
  - `protected-transactions.escrow.spec.ts`
  - 21 tests passed

Required full harness run:

- `npm run check:api:direct`
- Result: failed for unrelated test-environment issues.
- Current failure causes:
  - several non-financial specs stub `@nestjs/common` without `Global`
  - several non-financial specs stub `@nestjs/common` without `Inject`
  - local native `bcrypt` binding is missing at `node_modules/bcrypt/lib/binding/napi-v3/bcrypt_lib.node`
- Financial specs touched in this thread pass when run directly with their local optional dependency stubs.

## Remaining Risks

- Real payout provider transfer execution is still not implemented. Runtime is fail-closed for `paid` without provider reference.
- Provider refund initiation is not fully automated for every provider path. Webhook-driven refund/chargeback accounting is safe; initiating provider refunds still needs provider-specific idempotency confirmation.
- Reversal shortfall markers are in-process plus outbox/audit signaled. A durable reversal/shortfall table would be the next hardening step for multi-pod replay after restart.
- Full direct harness needs shared Nest test stub cleanup and local `bcrypt` native dependency repair before it can be used as an all-green launch gate.

## Handoff

Thread A / platform handoff:

- Add provider-backed payout transfer adapter and receipt persistence.
- Add durable financial reversal/shortfall receipt storage if multi-pod replay after restart must be certified.
- Normalize shared direct-test Nest stubs with `Global`, `Inject`, and related decorators.
- Repair or rebuild the local `bcrypt` native binding for full direct test execution.
