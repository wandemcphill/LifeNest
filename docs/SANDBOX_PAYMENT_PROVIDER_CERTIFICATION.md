# Sandbox Payment Provider Certification

Date: 2026-12-06T02:08:42.205Z
Run id: sandbox-20261206020840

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

- Reference: `LN-SANDBOX-1796522920771-e996e04c`
- Verify status: `abandoned`
- Checkout URL returned: true
- Secret classification: kind=`test` len=48
- Webhook secret classification: kind=`test` len=48

| Check | Result | Detail |
| --- | --- | --- |
| paystack.credentials | pass | test secret present (sk_test_…) |
| paystack.initialize | pass | checkout URL returned; reference=LN-SANDBOX-1796522920771-e996e04c |
| paystack.verify_unpaid | pass | verify status=abandoned (expected unpaid/abandoned before checkout) |
| paystack.webhook_legacy_hmac | pass | x-paystack-signature round-trip |
| paystack.webhook_modern_hmac | fail | PAYSTACK_WEBHOOK_SECRET is not a whsec_ signing secret; modern header path not sandbox-certified |

### korapay

- Secret classification: kind=`missing` len=0
- Webhook secret classification: kind=`missing` len=0

| Check | Result | Detail |
| --- | --- | --- |
| korapay.credentials | fail | KORAPAY_SECRET_KEY / KORA_SECRET_KEY missing or placeholder — cannot sandbox-certify Korapay |

## Gaps / next steps

- Supply Korapay **sandbox** secret + webhook secret in local `.env` (gitignored), then re-run this script.
- Configure a dedicated Paystack dashboard `whsec_` value as `PAYSTACK_WEBHOOK_SECRET` to certify the modern `Paystack-Signature` path against a real signing secret (legacy HMAC was still checked with the API test secret).
- Dashboard webhook delivery to a publicly reachable `/api/payments/webhooks/{provider}` URL was not exercised here (no tunnel/deploy).
- Full paid→settled lifecycle still requires a manual sandbox card checkout + webhook delivery.

## Command

```bash
node scripts/sandbox-payment-provider-certification.mjs
```

