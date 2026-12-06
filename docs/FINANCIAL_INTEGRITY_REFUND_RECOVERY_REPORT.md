# Financial integrity: refund SM, correlation, recovery — delivery report

Date: 2026-12-06

## 1–2. SHAs

| Milestone | SHA |
| --- | --- |
| Main before this wave (audited) | `18aa910d9b404d4e0f261ce8e8ce632540c8d804` |
| Final verified main | `c5c6855e8e3c52d56ec619e9465e53632e4a2478` (docs refresh may advance tip) |

## 3. Pull requests and merge commits

| PR | Title | Merge commit | CI |
| --- | --- | --- | --- |
| [#50](https://github.com/wandemcphill/LifeNest/pull/50) | Harden refund state machine, durable correlation, and protected refund gate | `f2d1868` | [success](https://github.com/wandemcphill/LifeNest/actions/runs/47635465055) |
| [#51](https://github.com/wandemcphill/LifeNest/pull/51) | Add durable refund submit recovery and Paystack reference | `dba7368` | [success](https://github.com/wandemcphill/LifeNest/actions/runs/47636522871) |
| [#52](https://github.com/wandemcphill/LifeNest/pull/52) | Make refund ledger reversals durable across restarts | `6faa168` | [success](https://github.com/wandemcphill/LifeNest/actions/runs/47636959931) |
| [#53](https://github.com/wandemcphill/LifeNest/pull/53) | Use separate Prisma clients for storefront cleanup race | `93c31bd` | [success](https://github.com/wandemcphill/LifeNest/actions/runs/47637464740) |
| [#54](https://github.com/wandemcphill/LifeNest/pull/54) | Document refund integrity hardening and sandbox certification layers | `c5c6855` | [success](https://github.com/wandemcphill/LifeNest/actions/runs/47637804321) |

Each PR CI job set (Static canon/API tests, Disposable PostgreSQL, Flutter/web) concluded **success**.

## 4. Exact files changed (wave)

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
- `docs/FINANCIAL_INTEGRITY_REFUND_RECOVERY_REPORT.md`

## 5. Database migrations introduced

Additive only:

- `20261206180000_payment_refund_provider_refund_id_idx` — index `PaymentRefund_provider_providerRefundId_idx`

CI disposable PostgreSQL applied this migration. Operator-requested apply to a connected Supabase project via session pooler is outside the CI disposable path and is not a hosting deploy.

## 6. Refund state-machine transition rules

| Current | Incoming | Behaviour |
| --- | --- | --- |
| pending | processing / succeeded / failed | allow |
| processing | succeeded / failed | allow |
| succeeded | processing / failed | ignore; audit `payment.refund.status_conflict` |
| succeeded | succeeded | idempotent |
| failed | processing / succeeded | ignore; requires authoritative reconcile (not auto webhook) |
| failed | failed | idempotent |

Implemented via `canApplyRefundStatus()` in `processRefundWebhook()`.

## 7. Cross-instance webhook correlation

`correlatePaymentRefundResolved()`:

1. Provider + `providerRefundId` (memory then Prisma `findFirst`)
2. Merchant refund reference (`LN-REFUND-…` / `refund_reference`)
3. Payment reference + unambiguous open/succeeded amount match
4. Ambiguous sets → `refund_ambiguous` quarantine

PG test: instance A creates refund; instance B correlates webhook from durable row.

## 8. Protected transaction refund policy

**Option A:** reject partial protected/escrow refunds before reservation/provider submit; only full remaining amount allowed. Duplicate full success still gated by ledger/escrow idempotency markers.

## 9. Provider reference changes

- Paystack `createRefund` serializes official `reference`; `fetchRefund` uses `GET /refund?reference=` / `GET /refund/:id`.
- Korapay already sent `reference` on initiate; unchanged contract retained.

## 10. Provider submission recovery design

- Durable claim metadata: claimed, claimedAt, attemptCount, leaseUntil, mayHaveAccepted, lastReconcile*, error class.
- SQL CAS claim before HTTP (`tryClaimProviderSubmit`).
- Ambiguous transport → keep processing + reconcile; no blind resubmit.
- Admin: `GET /payments/refunds/unresolved`, `POST /payments/refunds/:ref/reconcile` (safe lookup only).

## 11. Idempotency and ledger reversal guarantees

- Idempotency lookup before paid eligibility; replay after `refunded` returns original row.
- Incomplete `PaymentRefund` Prisma surface fails closed.
- Wallet `reverseCredit`/`recordDebit` hydrate by durable `businessKey` before append.
- Refund metadata `ledgerReversalCompleted` + outbox key prevents duplicate reverse on webhook replay.

## 12. PostgreSQL test scenarios and results

Covered in CI disposable PG + local unit suites:

| Scenario | Result |
| --- | --- |
| Competing partial reservations | pass (committed ≤ payment) |
| Same idempotency concurrent | pass (one row, ≤1 provider call with CAS) |
| Same key different amount | pass (conflict) |
| Failed releases reservation | pass |
| Restart accounting hydrate | pass |
| Timeout / ambiguous no double submit | pass |
| Retry after payment refunded | pass |
| Cross-instance webhook correlation | pass |
| Dual-Prisma storefront cleanup | pass (one cancel, stock once) |
| Local focused refund suites | **24/24 pass** (re-run 2026-12-06) |

## 13. CI run links

See table in §3. All listed workflow runs: **success**.

## 14. Paystack certification status

**passed_with_gaps** (sandbox re-run `sandbox-20261206180332`):

- initialize + unpaid verify + legacy HMAC: pass
- modern `whsec_` Paystack-Signature: **not certified**
- full paid→refund lifecycle: **not certified**
- no live charges/refunds

## 15. Korapay certification status

**blocked** — sandbox merchant secret absent.

## 16. Remaining limitations and risks

- No public dashboard webhook delivery proof.
- No full sandbox card checkout → settle → provider refund certification.
- Protected partial refunds intentionally unsupported (Option A).
- Korapay refund lookup adapter not wired (Paystack fetch path used for recovery where available).
- Modern Paystack `whsec_` header path uncertified.
- Secrets previously pasted in chat should be rotated.

## 17. Explicit non-actions (integrity wave automation)

- No Render/Vercel/Cloudflare hosting deploy performed for this wave.
- No live Paystack/Korapay charges or refunds initiated.
- No secrets committed to git.
- Disposable PostgreSQL used for CI concurrency tests.
- Sandbox script used test keys only (initialize/verify/local HMAC); not live refunds.
