# Payment Provider Implementation Report

Date: 2026-06-04

## Scope

Thread T converted the payment adapter path from local simulated checkout payloads toward real provider-backed execution for Paystack and Korapay while preserving existing LifeNest payment, escrow, wallet, audit, webhook inbox, and monotonic state-machine architecture.

No escrow/payment split math was changed.

## Providers wired

### Paystack

- Live initialization now calls `POST /transaction/initialize` against `PAYSTACK_BASE_URL` or `https://api.paystack.co`.
- Authentication uses `PAYSTACK_SECRET_KEY` as a bearer token.
- Amounts are sent in subunits.
- Customer email, local reference, callback URL, and metadata are forwarded.
- Normalized response stores authorization URL, access code, provider reference, request summary, and `providerExecution: "live"`.
- Transaction verification is available through `GET /transaction/verify/:reference`.
- Refund creation is available through `POST /refund`, including the official merchant `reference` field for LifeNest `LN-REFUND-…` correlation, plus `GET /refund?reference=` lookup for submission recovery.
- Webhook signature verification remains HMAC-SHA512 using `PAYSTACK_WEBHOOK_SECRET` or `PAYSTACK_SECRET_KEY`.

### Korapay

- Live initialization now calls `POST /api/v1/charges/initialize` against `KORAPAY_BASE_URL` or `https://api.korapay.com/merchant`.
- Authentication uses `KORAPAY_SECRET_KEY` or `KORA_SECRET_KEY` as a bearer token.
- Customer email, local reference, callback URL, notification URL, currency, amount, and sanitized metadata are forwarded.
- Normalized response stores checkout URL, provider reference, request summary, and `providerExecution: "live"`.
- Transaction verification is available through `GET /api/v1/charges/:reference`.
- Refund creation is available through `POST /api/v1/refunds/initiate`.
- Webhook signature verification is HMAC-SHA256 over the provider `data` payload using the merchant secret (`KORAPAY_SECRET_KEY` / `KORA_SECRET_KEY`), with optional `KORAPAY_WEBHOOK_SECRET` only as an explicit alias.

## Flow coverage

- Wallet funding: paid `wallet_topup` webhooks now credit the customer wallet through an explicit-reference wallet ledger credit. Replayed success events for the same payment reference reuse the original ledger mutation.
- Creator appreciation: existing wallet-backed appreciation and legacy `tip` purpose compatibility are preserved. Provider-backed payment initialization can still carry the existing purpose while mobile/client copy maps to Appreciation.
- Consultation payment: provider-backed initialization supports `consultation` purpose and preserves existing split settlement behavior when a recipient is supplied.
- Escrow funding: protected transactions continue to delegate settlement through the existing protected transaction handler when `metadata.protectedTransactionId` is present.
- Subscription payment: provider-backed initialization supports `subscription` purpose and preserves existing wallet split settlement behavior when a recipient is supplied.

## Webhook architecture

- Existing durable webhook inbox remains the first coordination point.
- Duplicate receipts are suppressed by provider/event id.
- Retryable receipts can be reclaimed after interruption.
- Payment status application remains monotonic:
  - late failure cannot regress paid/refunded/reversed transactions
  - refund events can move paid transactions to refunded
  - reversal, chargeback, and dispute events can move paid transactions to reversed
- Refund, reversal, chargeback, and dispute payloads now prefer original transaction references before provider refund/dispute references.
- Webhook result lineage preserves receipt, transaction, signature verification, processing attempts, and settlement/ledger outcome.

## Idempotency protection

- Duplicate charge/retry: provider-backed initialization checks the durable/local payment transaction by reference before calling the provider. Same intent returns the existing transaction instead of creating another provider charge.
- Duplicate callback/webhook: webhook inbox receipt keys suppress duplicate provider event ids.
- Duplicate replay with a different event id: wallet top-up settlement is guarded by explicit payment reference at the wallet ledger layer.
- Duplicate protected settlement: existing protected transaction and wallet settlement idempotency paths are preserved.
- Conflicting duplicate references: existing payment intent matching still rejects conflicting duplicate initialization details.

## Environment variables

- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_BASE_URL` optional
- `PAYSTACK_WEBHOOK_SECRET` optional; falls back to `PAYSTACK_SECRET_KEY`
- `KORAPAY_SECRET_KEY` or `KORA_SECRET_KEY`
- `KORAPAY_BASE_URL` optional
- `KORAPAY_WEBHOOK_SECRET` optional; falls back to Korapay secret keys
- `PAYMENT_WEBHOOK_BASE_URL`, `PUBLIC_API_BASE_URL`, or `API_PUBLIC_URL` for generated provider notification URLs

## Validation completed

- `npm --workspace packages/contracts run check` passed.
- `npm --workspace apps/api run typecheck` passed.
- Targeted provider/webhook tests passed: 10 tests, 0 failures.
- `npm run check:api:direct` passed: 198 tests, 0 failures.
- `npm test` was attempted and failed because the monorepo has no root `test` script.

## Remaining payment gaps

- Sandbox provider certification was run via `npm run certify:payments:sandbox` (see `docs/SANDBOX_PAYMENT_PROVIDER_CERTIFICATION.md`): Paystack test initialize/verify/legacy webhook HMAC passed; Korapay blocked without sandbox secrets; modern Paystack `whsec_` header and public webhook delivery remain outstanding.
- Default webhook URL generation depends on `PAYMENT_WEBHOOK_BASE_URL`, `PUBLIC_API_BASE_URL`, or `API_PUBLIC_URL`; deployment must ensure the value includes the externally routable API prefix used by provider dashboards.
- Chargeback handling is state-machine ready and maps dispute/chargeback events to reversed, but provider-specific operational chargeback workflows still need live provider-event mapping during staging certification.
- **Refund workflow status: orchestration + integrity hardening landed; live refund certification still outstanding.** Admin `POST /payments/refunds` creates durable `PaymentRefund` rows (idempotency, `LN-REFUND-…`, pending/processing/succeeded/failed). Refund status transitions are monotonic (succeeded/failed terminals cannot be downgraded by delayed webhooks; conflicts are audited). Webhook correlation is PostgreSQL-authoritative across instances. Provider submit claims use durable CAS + reconcile (no blind resubmit); Paystack merchant `reference` is sent. Idempotent retries return the original record even after the payment is fully refunded. Protected/escrow payments reject partial refunds (Option A). Wallet/settlement reversals are keyed by durable ledger business keys with `ledgerReversalCompleted` markers. Admin `GET /payments/refunds/unresolved` and `POST /payments/refunds/:ref/reconcile` support safe reconciliation only. Do not treat live provider refunds as certified until sandbox/staging refund certification runs.
- Existing `/tips` and legacy `tip` purpose compatibility remains until backend/mobile aliases can migrate safely to durable Appreciation naming.

## References

- Paystack transaction API: https://paystack.com/docs/api/transaction/
- Paystack webhooks: https://paystack.com/docs/payments/webhooks/
- Korapay checkout redirect: https://developers.korapay.com/docs/checkout-redirect
- Korapay webhooks: https://developers.korapay.com/docs/webhooks
