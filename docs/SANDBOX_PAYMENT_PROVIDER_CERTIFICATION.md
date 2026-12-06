# Sandbox Payment Provider Certification

Date: 2026-12-06T21:08:16.402Z
Run id: sandbox-20261206210813

## Scope

- Mode: **sandbox / test credentials only**.
- Actions: provider initialize + verify (unpaid) + local webhook HMAC round-trip.
- Refund APIs: only when `SANDBOX_SETTLED_PAYMENT_REFERENCE` is set; otherwise lifecycle marked blocked.
- Explicitly **not** performed: card checkout completion, live keys, Render deploy, production DB changes from this script.
- Secrets were not printed.

## Results

| Provider | Status |
| --- | --- |
| Paystack | **passed_with_gaps** |
| Korapay | **blocked** |
| Refund lifecycle | **blocked** |
| Overall | **partial** |

### paystack

- Reference: `LN-SANDBOX-1796591293130-383389b8`
- Verify status: `abandoned`
- Checkout URL returned: true
- Secret classification: kind=`test` len=48
- Webhook secret classification: kind=`test` len=48

| Check | Result | Detail |
| --- | --- | --- |
| paystack.credentials | pass | test secret present (sk_test_…) |
| paystack.initialize | pass | checkout URL returned; reference=LN-SANDBOX-1796591293130-383389b8 |
| paystack.verify_unpaid | pass | verify status=abandoned (expected unpaid/abandoned before checkout) |
| paystack.webhook_legacy_hmac | pass | x-paystack-signature round-trip |
| paystack.webhook_modern_hmac | fail | PAYSTACK_WEBHOOK_SECRET is not a whsec_ signing secret; modern header path not sandbox-certified |

### korapay

- Secret classification: kind=`missing` len=0
- Webhook secret classification: kind=`missing` len=0

| Check | Result | Detail |
| --- | --- | --- |
| korapay.credentials | fail | KORAPAY_SECRET_KEY / KORA_SECRET_KEY missing or placeholder — cannot sandbox-certify Korapay |

### refund lifecycle

- Provider: `paystack`
- Refund APIs called: false

| Check | Result | Detail |
| --- | --- | --- |
| refund.lifecycle.gated | fail | SANDBOX_SETTLED_PAYMENT_REFERENCE unset — paid→refund lifecycle not certified (no checkout automation) |

## Certification layers (honest)

| Layer | Status |
| --- | --- |
| 1. Unit / direct API integrity suites | covered in CI |
| 2. Disposable PostgreSQL concurrency | covered in CI |
| 3. Provider sandbox initialize/verify/local HMAC | **partial/passed** |
| 4. Public dashboard webhook delivery | **not tested** |
| 5. Full sandbox payment + refund lifecycle | **blocked** |
| 6. Live-production charges/refunds | **not certified** |

## Gaps / next steps

- Supply a valid Korapay **sandbox** merchant secret in local `.env` (gitignored), then re-run this script.
- Configure a dedicated Paystack dashboard `whsec_` value as `PAYSTACK_WEBHOOK_SECRET` to certify the modern `Paystack-Signature` path (legacy HMAC was still checked with the API test secret).
- Set `SANDBOX_SETTLED_PAYMENT_REFERENCE` (and optional `SANDBOX_SETTLED_PAYMENT_PROVIDER`) to a settled sandbox payment, then re-run to exercise createRefund + fetchRefund.
- Dashboard webhook delivery to a publicly reachable `/api/payments/webhooks/{provider}` URL was not exercised here (no tunnel/deploy).
- Card checkout completion is still manual; this script does not automate paid settlement.

## Command

```bash
node scripts/sandbox-payment-provider-certification.mjs
```

