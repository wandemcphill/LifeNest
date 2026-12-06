# Sandbox Payment Provider Certification

Date: 2026-12-06T18:03:33.950Z
Run id: sandbox-20261206180332

## Scope

- Mode: **sandbox / test credentials only**.
- Actions: provider initialize + verify (unpaid) + local webhook HMAC round-trip.
- Explicitly **not** performed: card checkout completion, live keys, refund APIs, Render deploy, production DB changes from this script.
- Secrets were not printed.

## Results

| Provider | Status |
| --- | --- |
| Paystack | **passed_with_gaps** |
| Korapay | **blocked** |
| Overall | **partial** |

### paystack

- Reference: `LN-SANDBOX-1796580212140-6629fd80`
- Verify status: `abandoned`
- Checkout URL returned: true
- Secret classification: kind=`test` len=48
- Webhook secret classification: kind=`test` len=48

| Check | Result | Detail |
| --- | --- | --- |
| paystack.credentials | pass | test secret present (sk_test_…) |
| paystack.initialize | pass | checkout URL returned; reference=LN-SANDBOX-1796580212140-6629fd80 |
| paystack.verify_unpaid | pass | verify status=abandoned (expected unpaid/abandoned before checkout) |
| paystack.webhook_legacy_hmac | pass | x-paystack-signature round-trip |
| paystack.webhook_modern_hmac | fail | PAYSTACK_WEBHOOK_SECRET is not a whsec_ signing secret; modern header path not sandbox-certified |

### korapay

- Secret classification: kind=`missing` len=0
- Webhook secret classification: kind=`missing` len=0

| Check | Result | Detail |
| --- | --- | --- |
| korapay.credentials | fail | KORAPAY_SECRET_KEY / KORA_SECRET_KEY missing or placeholder — cannot sandbox-certify Korapay |

## Certification layers (honest)

| Layer | Status |
| --- | --- |
| 1. Unit / direct API tests (identity, refund SM, submit recovery, ledger reversal, authz) | covered in CI (#50–#53) + local re-run 24/24 pass |
| 2. Disposable PostgreSQL concurrency (refund reservation, cross-instance correlation, dual-Prisma storefront cleanup) | covered in CI on PRs #50–#53 |
| 3. Provider sandbox initialize/verify/local HMAC | **partial** (this report) |
| 4. Public dashboard webhook delivery | **not tested** |
| 5. Full sandbox payment + refund lifecycle (card checkout → settle → provider refund) | **not certified** |
| 6. Live-production charges/refunds | **not certified** |

## Gaps / next steps

- Supply Korapay **sandbox** secret in local `.env` (gitignored), then re-run this script.
- Configure a dedicated Paystack dashboard `whsec_` value as `PAYSTACK_WEBHOOK_SECRET` to certify the modern `Paystack-Signature` path (legacy HMAC was still checked with the API test secret).
- Dashboard webhook delivery to a publicly reachable `/api/payments/webhooks/{provider}` URL was not exercised here (no tunnel/deploy).
- Full paid→settled lifecycle and live refund APIs still require explicit sandbox card checkout / refund certification; not part of this run.
- Admin refund orchestration + monotonic SM + durable submit recovery + ledger reversal durability landed in-app; live provider refund calls were **not** exercised here.

## Command

```bash
node scripts/sandbox-payment-provider-certification.mjs
```
