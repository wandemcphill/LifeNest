# Financial integrity: refund SM, correlation, recovery — delivery report

Date: 2026-12-06

## SHAs

| Milestone | SHA |
| --- | --- |
| Main before this wave | `18aa910d9b404d4e0f261ce8e8ce632540c8d804` |
| Final main after merge | `93c31bd09ae2d13bc6465518f94898cf4da41328` |

## Pull requests

| PR | Title | Merge |
| --- | --- | --- |
| [#50](https://github.com/wandemcphill/LifeNest/pull/50) | Harden refund state machine, durable correlation, and protected refund gate | `f2d1868` |
| [#51](https://github.com/wandemcphill/LifeNest/pull/51) | Add durable refund submit recovery and Paystack reference | `dba7368` |
| [#52](https://github.com/wandemcphill/LifeNest/pull/52) | Make refund ledger reversals durable across restarts | `6faa168` |
| [#53](https://github.com/wandemcphill/LifeNest/pull/53) | Use separate Prisma clients for storefront cleanup race | `93c31bd` |

## Files changed (wave)

- `apps/api/src/modules/payments/payment.service.ts`
- `apps/api/src/modules/payments/payments.controller.ts`
- `apps/api/src/modules/payments/providers/paystack.provider.ts`
- `apps/api/src/modules/wallet/wallet.service.ts`
- `apps/api/src/database/prisma/schema.prisma`
- `apps/api/src/database/prisma/migrations/20261206180000_payment_refund_provider_refund_id_idx/migration.sql`
- `apps/api/test/payment-refund-state-machine.spec.ts`
- `apps/api/test/payment-refund-submit-recovery.spec.ts`
- `apps/api/test/payment-refund-ledger-reversal.spec.ts`
- `apps/api/test/payment-refund-postgres.integration.spec.ts`
- `apps/api/test/payment-refund-authz.spec.ts`
- `apps/api/test/payment-provider-identity-refund-webhooks.spec.ts`
- `apps/api/test/payment-webhook-inbox.spec.ts`
- `apps/api/test/direct-messages-postgres.integration.spec.ts`
- `docs/SANDBOX_PAYMENT_PROVIDER_CERTIFICATION.md`
- `docs/PAYMENT_PROVIDER_IMPLEMENTATION_REPORT.md`
- `docs/FINANCIAL_INTEGRITY_REFUND_RECOVERY_REPORT.md` (this file)

## Migrations

Additive index only:

- `PaymentRefund_provider_providerRefundId_idx` on `("provider", "providerRefundId")`

No production migration was applied by this workstream.

## Refund state-machine rules

| Current | Incoming | Behaviour |
| --- | --- | --- |
| pending | processing / succeeded / failed | allowed |
| processing | succeeded / failed | allowed |
| succeeded | processing / failed | ignored; conflict audited |
| succeeded | succeeded | idempotent |
| failed | processing / succeeded | ignored; conflict audited (requires explicit reconciliation) |
| failed | failed | idempotent |

## Cross-instance webhook correlation

`correlatePaymentRefundResolved()` order:

1. Provider + provider refund id (memory then Prisma)
2. Merchant refund reference (`LN-REFUND-…` / `refund_reference`)
3. Payment reference + unambiguous open/succeeded amount match
4. Ambiguous candidate sets → `refund_ambiguous` quarantine

## Protected refund policy

Option A: payments with `protectedTransactionId` / `protectedCheckout` may only refund the full remaining refundable amount; partials are rejected before provider submission.

## Provider reference / recovery

- Paystack `createRefund` sends official `reference`; `fetchRefund` supports `GET /refund?reference=` recovery.
- Korapay continues to send merchant `reference` on initiate.
- Submit claims use durable CAS (`providerSubmitClaimed` metadata + SQL update) with lease/attempt/reconcile fields.
- Ambiguous transport errors keep reservation; retries reconcile, never blind-resubmit.
- Idempotency is resolved before paid eligibility so retries work after the payment is `refunded`.
- Incomplete Prisma `PaymentRefund` injection fails closed.

## Ledger reversal guarantees

- `reverseCredit` / `recordDebit` hydrate durable ledger rows by `businessKey` before creating new debits.
- Successful refund accounting sets `ledgerReversalCompleted` on the refund metadata and emits outbox `refund.ledger_reversal_completed`.

## PostgreSQL / CI evidence

- Disposable PostgreSQL job passed on PRs #50–#53 (refund concurrency + cross-instance correlation + dual-Prisma cleanup).
- Mandatory API typecheck/tests and Flutter jobs passed on each PR.

## Sandbox certification

- Local Paystack/Korapay sandbox secrets were **not** present in this session → certification script **not** re-run.
- Prior report stands: Paystack initialize/verify/legacy HMAC partial; modern `whsec_` not certified; Korapay blocked; no public webhook delivery; no full paid→refund lifecycle; no live production charges/refunds.

## Explicit non-actions

No production database migration, live Paystack/Korapay charge or refund, or Render/hosting deploy was performed.
