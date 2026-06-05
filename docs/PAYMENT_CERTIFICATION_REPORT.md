# Payment Certification Report

Date: 2026-06-04

Repository audited: `C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged`

Scope: wallet funding, consultation payment, NestReel appreciation, escrow creation, escrow release, refund flow, dispute flow, and chargeback flow against the integrated Paystack and Korapay provider code paths.

This report is a source and automated-test certification. No deployment was performed, and no live Paystack or Korapay money movement was executed.

## Executive Verdict

LifeNest has real Paystack and Korapay provider adapters, a durable payment webhook inbox, wallet ledger idempotency, protected escrow release controls, durable NestReel appreciation accounting, and direct-test coverage across the major payment paths.

The system is not yet certified for unattended production money movement because two areas remain operationally high risk:

- Direct consultation payment marking through `POST /consultations/:id/pay` is a booking-state marker, not a provider-settled payment confirmation.
- Refund and chargeback webhooks update payment status, but automatic downstream reversal accounting is not complete for every already-settled wallet or escrow path. Escrow dispute refunds are marked `accountingRequired`.

Production readiness score: **82 / 100**

Meaning: source-level implementation is substantially ready, but live-money launch should remain blocked until staging proves provider credentials, webhook signatures, settlement reconciliation, and refund/chargeback accounting with real Paystack and Korapay events.

## Provider Integration Review

| Provider | Status | Evidence | Notes |
| --- | --- | --- | --- |
| Paystack | Implemented | `PaystackProvider.initializeTransactionLive`, bearer auth, subunit amount conversion, transaction verify, refund API, HMAC SHA-512 webhook signature verification | Requires `PAYSTACK_SECRET_KEY`; webhook validation uses `PAYSTACK_WEBHOOK_SECRET` or secret key fallback. |
| Korapay | Implemented | `KorapayProvider.initializeTransactionLive`, bearer auth, customer and notification URL payload, transaction verify, refund API, HMAC SHA-256 webhook signature verification | Requires `KORAPAY_SECRET_KEY` or `KORA_SECRET_KEY`; webhook validation uses `KORAPAY_WEBHOOK_SECRET`, secret key, or `KORA_SECRET_KEY`. |
| Runtime secret validation | Implemented for strict runtime | `runtime-env.ts` requires Paystack and Korapay secret and webhook secret variables in certification, staging, and production modes | This is strong only if strict runtime validation is active before serving traffic. |

No fake provider assumption was used for this certification. Direct tests mock provider HTTP calls to verify request construction, idempotency, and webhook handling, but the report does not treat those mocks as live settlement proof.

## Flow Certification Matrix

| Flow | Status | Certification Finding | Remaining Risk |
| --- | --- | --- | --- |
| Wallet funding | Certified for source and tests | Provider-backed intent creation suppresses duplicate charges by reference. Paid wallet top-up webhooks credit a customer wallet exactly once across replayed success events. | Requires staging webhook with real provider event IDs and signature headers. |
| Consultation payment | Partially certified | Generic payment service supports `consultation` purpose settlement. Protected checkout can use consultation-like entity types. | Direct `/consultations/:id/pay` only marks `paymentStatus = paid`; it is not provider-confirmed. This endpoint should not be used as live money proof without an authorization/provider-gated wrapper. |
| NestReel appreciation | Certified for durable wallet-backed appreciation | `TippingService.sendAppreciation` creates tip receipt, wallet ledger entries, creator earnings, audit log, idempotency record, and ranking-isolation metadata. Tests verify ranking order and rank signals do not change. | Legacy NestPulse coin boost/tip paths still exist as coin/action infrastructure; they should remain outside live payment certification and outside ranking authority. |
| Escrow creation | Certified for source and tests | Protected checkout creates escrow record, payment intent, payment reference mapping, expiration, auto-release metadata, and trust signals. | Provider-backed live checkout must be staged per provider before production. |
| Escrow release | Certified for source and tests | Release challenge gates, actor checks, idempotency keys, release locks, `release_pending`, wallet settlement, escrow fee recording, dispute checks before and after settlement, and release attempts are implemented. | Settlement depends on wallet persistence and durable outbox health. |
| Refund flow | Partially certified | Provider refund events normalize to `refunded`; dispute resolutions can move escrow to `refunded`; payout failures/cancellations create refund ledger reversals. | Automatic refund ledger reversal for all paid and already-settled wallet/escrow paths is incomplete. Escrow dispute refund states carry `accountingRequired`. |
| Dispute flow | Certified for source and tests | Only participants can open disputes after funding. Admin/moderator review is required for transitions. Open disputes block release. Duplicate active disputes are guarded by active dispute lookup and unique `activeKey`. | Split/refund outcomes still need operational accounting completion. |
| Chargeback flow | Partially certified | Chargeback/dispute/reversal provider events normalize to `reversed` and cannot be regressed by later paid/failed webhooks. | Downstream wallet clawback, escrow hold/reversal workflows, and provider dispute evidence operations are not fully automated. |

## 1. State Machine Review

### Payment transactions

Payment statuses are normalized to:

- `initialized`
- `paid`
- `failed`
- `abandoned`
- `refunded`
- `reversed`

The webhook state machine is monotonic:

- `paid` cannot regress to `failed`, `abandoned`, or `initialized`.
- `refunded` and `reversed` are terminal.
- Refund or reversal states can only apply after `paid`.
- Late status regressions are audited as `payment.webhook.status_regression_ignored`.

Provider event normalization maps refund terms to `refunded` and reversal, chargeback, or dispute terms to `reversed`.

### Wallet ledger

Wallet ledger mutation is append-style and balance-aware:

- Credits and settlements use deterministic references and business keys.
- Duplicate ledger entries with the same business key replay only when details match.
- Mismatched duplicate details fail closed.
- Debits cannot create negative available balances.
- Ledger entries carry previous and current hashes for integrity checks.

### Protected escrow

Escrow statuses include:

- `awaiting_payment`
- `funded_held`
- `accepted`
- `in_progress`
- `completion_submitted`
- `release_pending`
- `released`
- `disputed`
- `refunded`
- `cancelled`
- `expired`
- `auto_release_pending`

Important transition behavior:

- Payment webhook funding moves escrow to `funded_held` only when the paid amount matches the quote.
- Release attempts require a QR, PIN, admin override, or auto-release path.
- Release moves through `release_pending` before settlement and `released` after settlement.
- Open disputes block release.
- Admin/moderator dispute resolution can release, refund, or split.

### NestReel appreciation

Durable appreciation is wallet-backed:

- Sender wallet is debited.
- Platform wallet is credited for platform fee.
- Creator earnings are recorded as pending with a hold.
- Receipts and audit logs are persisted.
- Idempotency record stores the response.
- Ranking-isolation metadata is persisted.

### Consultation booking payment

Consultation bookings default to `paymentStatus = pending`. `markConsultationPaid` changes the booking to `paid` and records a clinical timeline event.

Certification note: direct consultation payment marking is not equivalent to Paystack/Korapay payment settlement. For production money movement, consultation payment should use the provider payment or protected checkout path, and booking payment status should be tied to verified webhook settlement.

## 2. Duplicate Event Protection

| Layer | Mechanism | Assessment |
| --- | --- | --- |
| Provider payment intent | Existing payment reference returns the existing transaction after checking same amount, provider, currency, purpose, recipient type, and recipient id | Strong duplicate charge suppression by reference. |
| Webhook receipt | Unique `provider:eventId` key and unique provider/event ID pair | Strong duplicate webhook suppression. |
| Webhook processing | DB-first claim with `processingStatus`, `claimedAt`, `leaseUntil`, retryable recovery, and duplicate counters | Strong distributed replay protection. |
| Wallet ledger | Unique durable `businessKey`; replay allowed only with matching lineage | Strong duplicate ledger protection. |
| Escrow release | Unique release attempt `idempotencyKey`, per-escrow release lock, persisted release attempts | Strong duplicate release protection. |
| Disputes | Active dispute lookup plus `activeKey` unique constraint | Strong duplicate active-dispute protection. |
| Appreciation | Unique appreciation idempotency key with request hash | Strong duplicate appreciation protection. |

Risk: webhook event ID fallback can synthesize an ID from reference, event, and status when provider-specific IDs are absent. This is safer than accepting anonymous events but should be verified against real Paystack and Korapay payloads so distinct lifecycle events do not collapse unexpectedly.

## 3. Idempotency Review

Positive findings:

- Payment provider initialization reuses an existing transaction by reference and fails if the same reference is reused with different intent.
- Webhook inbox supports replay, retryable recovery, stale claim recovery, and applied duplicate suppression.
- Wallet ledger uses business keys and lineage checks.
- Escrow release attempts require or generate idempotency keys and persist them.
- Appreciation accepts `Idempotency-Key` header or body fallback, stores request hash, replays identical requests, and rejects conflicting requests.

Gaps:

- Direct consultation `pay` endpoint has no provider idempotency or provider verification in its own handler.
- Refund/chargeback accounting lacks a single end-to-end idempotency object tying provider reversal event, payment status transition, wallet reversal, escrow accounting, and audit record together.

## 4. Ledger Consistency Review

Positive findings:

- Wallet settlement enforces 40/60 split and balances gross amount.
- Wallet top-up credits are replay-safe by payment reference.
- Settlement entries include platform and recipient ledger entries.
- Escrow release settlement uses deterministic references:
  - `escrow:<escrowId>:principal`
  - `escrow:<escrowId>:fee`
- Ledger entries persist durable wallet payloads, previous hash, entry hash, original reference, and business key.
- Appreciation creates sender debit and platform fee ledger entries in the same durable transaction as tip, earnings, audit, and idempotency records.

Gaps:

- Provider refund and chargeback events update payment status but do not uniformly create compensating wallet ledger entries for every downstream settlement path.
- Escrow dispute refunds intentionally mark `accountingRequired`; this is correct as a safety flag, but it means refund accounting is not fully automated.

## 5. Refund Consistency Review

Implemented:

- Paystack and Korapay providers expose refund API methods.
- Refund-like webhook events normalize to `refunded`.
- Payment state permits refund only from `paid`.
- Late paid or failed events cannot regress a refunded transaction.
- Wallet payout failure/cancellation creates a refund ledger reversal for the payout debit.
- Escrow dispute resolution can move an escrow to `refunded`.

Not fully production-certified:

- No complete automatic reversal path was found that consistently unwinds wallet top-up credits, consultation settlements, appreciation earnings, and escrow settlements after provider refund events.
- Escrow refund/split outcomes require follow-up accounting execution.

Required production action:

- Add or verify a refund accounting worker that creates idempotent compensating ledger entries, reconciles provider refund IDs, and closes `accountingRequired` escrow outcomes before enabling unattended production refunds.

## 6. Chargeback Consistency Review

Implemented:

- Paystack dispute/chargeback events and Korapay reversal-like events normalize to `reversed`.
- `reversed` is terminal in the payment status state machine.
- Late success or failure events cannot undo a reversal.
- Chargeback status is auditable through payment webhook receipt and payment transaction status.

Not fully production-certified:

- Chargeback clawback accounting is not fully automated across wallets, escrow, creator earnings, and platform fee entries.
- Provider dispute response workflows, evidence upload to providers, and reserve/hold accounting were not proven by tests.

Required production action:

- Implement or operationally require a chargeback case workflow that freezes affected balances, records compensating ledger entries idempotently, and reconciles provider dispute IDs.

## 7. Provider Mismatch Risks

| Risk | Current Mitigation | Residual Risk |
| --- | --- | --- |
| Same reference reused across providers | Existing transaction intent comparison includes provider and rejects mismatched reuse | Strong if all payment intents pass through `PaymentService`. |
| Provider amount mismatch | Reconciliation report can detect provider/local amount mismatch; escrow funding checks expected amount | Live settlement still needs scheduled reconciliation from real provider exports or APIs. |
| Currency mismatch | Reconciliation report compares normalized currency | Staging must verify provider currency payload shape. |
| Status mismatch | Reconciliation report compares normalized provider/local status | Provider-specific statuses should be mapped using live payload samples. |
| Missing webhook secret | Strict runtime requires webhook secrets in certification, staging, and production | If strict validation is bypassed, webhook verification becomes not required. |
| Missing event ID | Event ID resolver falls back to payload IDs, reference, event, and status | Real provider payload validation is required to avoid event collision. |
| Paystack subunit vs Korapay major amount | Provider adapters implement different amount conversion rules | Needs staging verification for non-NGN and decimal amounts. |
| Refund and chargeback provider references | Webhook reference extraction handles payment/reference nested shapes | Requires live payload confirmation for refund, dispute, and chargeback events. |

## 8. Production Readiness Score

Score: **82 / 100**

Score breakdown:

| Area | Score | Rationale |
| --- | --- | --- |
| Provider adapter implementation | 17 / 20 | Real Paystack and Korapay adapters with live initialization and signatures. No live provider run in this certification. |
| Webhook idempotency and duplicate protection | 18 / 20 | Durable inbox with leasing, retry, replay suppression, and tests. Event ID fallback needs live payload validation. |
| Wallet ledger consistency | 16 / 20 | Strong business-key and hash-chain approach. Refund/chargeback reversal automation incomplete. |
| Escrow state safety | 17 / 20 | Strong release/dispute gates and tests. Refunded/split outcomes require accounting follow-through. |
| Consultation payment readiness | 6 / 10 | Generic payment purpose exists, but direct consultation pay endpoint is manual state marking. |
| NestReel appreciation readiness | 8 / 10 | Durable, wallet-backed, idempotent, ranking-isolated. Legacy coin paths remain separate from certification. |
| Operational readiness | 18 / 20 | Runtime secret validation and direct checks pass. Needs staging provider reconciliation and no deployment was performed. |

## Required Verification

Command run:

```powershell
npm run check:api:direct
```

Result: **passed**

Observed summary:

- Tests: 198
- Pass: 198
- Fail: 0

## Evidence Files Audited

| Area | Files |
| --- | --- |
| Payment service and controller | `apps/api/src/modules/payments/payment.service.ts`, `apps/api/src/modules/payments/payments.controller.ts` |
| Providers | `apps/api/src/modules/payments/providers/paystack.provider.ts`, `apps/api/src/modules/payments/providers/korapay.provider.ts` |
| Wallet ledger | `apps/api/src/modules/wallet/wallet.service.ts` |
| Escrow | `apps/api/src/modules/protected-transactions/protected-transactions.service.ts` |
| Consultation payment marker | `apps/api/src/modules/consultations/consultation.service.ts`, `apps/api/src/modules/consultations/consultations.controller.ts` |
| NestReel appreciation | `apps/api/src/modules/tipping/tipping.service.ts`, `apps/api/src/modules/tipping/tipping.controller.ts` |
| Runtime env validation | `apps/api/src/common/runtime/runtime-env.ts` |
| Prisma persistence | `apps/api/src/database/prisma/schema.prisma`, payment, wallet, escrow, and appreciation migrations |
| Tests | `apps/api/test/payment-provider-integration.spec.ts`, `apps/api/test/payment-webhook-inbox.spec.ts`, `apps/api/test/protected-transactions.escrow.spec.ts`, `apps/api/test/tipping-appreciation.spec.ts` |

## Blockers Before Live Production Money Movement

1. Replace or gate direct consultation payment marking so `paymentStatus = paid` is only set from provider-confirmed payment or protected checkout settlement.
2. Add or verify an idempotent refund accounting worker for all affected ledger paths.
3. Add or verify an idempotent chargeback accounting and balance-freeze workflow.
4. Run staging Paystack and Korapay webhook tests with real signatures and real provider event IDs.
5. Run provider reconciliation against real provider transaction exports or API responses.
6. Confirm strict runtime environment validation is active in staging and production.

## Certification Conclusion

LifeNest payment infrastructure is structurally strong for payment intent idempotency, webhook duplicate suppression, wallet ledger safety, protected escrow release safety, and durable NestReel appreciation accounting.

The system should not be considered fully live-money certified until consultation payment marking is provider-bound and refund/chargeback reversal accounting is automated or operationally enforced with idempotent ledger entries and reconciliation evidence.
