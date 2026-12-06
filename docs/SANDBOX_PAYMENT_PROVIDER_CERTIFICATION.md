# Sandbox Payment Provider Certification

Date: 2026-12-06T03:38:24.362Z
Run id: sandbox-20261206033822

## Scope

- Mode: **sandbox / test credentials only**.
- Actions: provider initialize + verify (unpaid) + local webhook HMAC round-trip.
- Explicitly **not** performed: card checkout completion, live keys, refund APIs, Render deploy, production DB changes.
- Secrets were not printed.

## Results

| Provider | Status |
| --- | --- |
| Paystack | **passed_with_gaps** |
| Korapay | **blocked** |
| Overall | **partial** |

### paystack

- Reference: `LN-SANDBOX-1796528302895-07615291`
- Verify status: `abandoned`
- Checkout URL returned: true
- Secret classification: kind=`test` len=48
- Webhook secret classification: kind=`test` len=48

| Check | Result | Detail |
| --- | --- | --- |
| paystack.credentials | pass | test secret present (sk_test_…) |
| paystack.initialize | pass | checkout URL returned; reference=LN-SANDBOX-1796528302895-07615291 |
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
| Unit / direct API tests (identity, refund lifecycle, authz) | covered in CI |
| Disposable PostgreSQL concurrency (refund reservation + storefront cleanup) | covered in CI |
| Provider sandbox initialize/verify/local HMAC | **partial** (this report) |
| Public dashboard webhook delivery | **not tested** |
| Live-production charges/refunds | **not certified** |

## Gaps / next steps

- Supply Korapay **sandbox merchant secret** (`KORAPAY_SECRET_KEY`) in local `.env` (gitignored), then re-run this script. `KORAPAY_WEBHOOK_SECRET` remains optional alias only.
- Configure a dedicated Paystack dashboard `whsec_` value as `PAYSTACK_WEBHOOK_SECRET` to certify the modern `Paystack-Signature` path (legacy HMAC was still checked with the API test secret).
- Dashboard webhook delivery to a publicly reachable `/api/payments/webhooks/{provider}` URL was not exercised here (no tunnel/deploy).
- Full paid→settled lifecycle and live refund APIs still require explicit sandbox card checkout / refund certification; not part of this run.
- Admin refund orchestration API exists in-app; live provider refund calls were **not** exercised here.

## Command

```bash
node scripts/sandbox-payment-provider-certification.mjs
```

