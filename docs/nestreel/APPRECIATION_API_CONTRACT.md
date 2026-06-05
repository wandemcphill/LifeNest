# Creator Appreciation API Contract

Status: current durable appreciation contract for backend/mobile parity.

Creator appreciation is a wallet-backed, one-time payment flow. It must remain isolated from NestReel ranking, discovery reach, recommendation inputs, public engagement counters, and creator earnings totals in patient-facing UI.

## Durable Route

| Route | Purpose |
| --- | --- |
| `POST /tipping/appreciations` | Sends one durable wallet-backed appreciation to a verified creator or provider. |

Legacy compatibility remains in place:

- `/creator-economy/tips` is a legacy creator-economy event path, not the mobile durable appreciation endpoint.
- Internal persisted rows may still use the `Tip` model and `tip` ledger entry type until backend/mobile aliases can migrate safely.
- Public/mobile copy must use Appreciation language.

## Request Headers

| Header | Required | Behavior |
| --- | --- | --- |
| `Idempotency-Key` | Preferred | UUID v4 key for duplicate-safe retry and replay. Header value is trimmed. |

Safe fallback for clients that cannot send custom headers:

```json
{
  "idempotencyKey": "10000000-0000-4000-8000-000000000001",
  "recipientId": "creator-123",
  "recipientType": "creator",
  "amount": 500,
  "currency": "NGN"
}
```

If both are present, `Idempotency-Key` wins.

## Request Body

```json
{
  "recipientId": "creator-123",
  "recipientType": "creator",
  "amount": 500,
  "currency": "NGN",
  "contextType": "nestreel",
  "contentType": "nestreel",
  "contentId": "reel-123",
  "contentSafety": {
    "moderationState": "approved",
    "misinformationRisk": 0,
    "unsafe": false,
    "amplificationAllowed": true
  },
  "metadata": {
    "client": "mobile"
  }
}
```

Supported recipients are verified creators and verified healthcare professionals. Storefronts, merchants, peer-to-peer room recipients, self-appreciation, offline/deferred financial requests, unsafe content, and moderated recipients fail closed.

## Success Response

```json
{
  "status": "accepted",
  "accepted": true,
  "paymentStatus": "charged",
  "deduped": false,
  "appreciationId": "tip-123",
  "reference": "appreciation-abc",
  "amount": 500,
  "currency": "NGN",
  "platformFee": 200,
  "creatorAmount": 300,
  "recipient": {
    "id": "creator-123",
    "type": "creator",
    "displayName": "Creator"
  },
  "receipt": {},
  "creatorReceipt": {
    "senderLabel": "a LifeNest member"
  },
  "earnings": {
    "id": "earnings-123",
    "status": "pending",
    "holdUntil": "2026-06-11T00:00:00.000Z"
  },
  "safety": {
    "moderationState": "approved",
    "misinformationRisk": 0
  },
  "rankingIsolation": {
    "affectsRanking": false,
    "affectsVisibility": false,
    "affectsRecommendations": false,
    "signal": "none"
  }
}
```

On an identical retry with the same idempotency key and request body, the backend returns the original result with `deduped: true`. It must not create a second wallet debit, ledger entry, receipt, creator earnings row, or audit lineage.

## Failure Responses

Insufficient funds:

```json
{
  "status": "failed",
  "accepted": false,
  "paymentStatus": "not_charged",
  "failure": "insufficient_funds",
  "message": "Insufficient wallet balance."
}
```

Safety or eligibility blocked:

```json
{
  "status": "failed",
  "accepted": false,
  "paymentStatus": "not_charged",
  "failure": "safety_blocked",
  "message": "Appreciation isn't available for this content."
}
```

Idempotency conflict:

```json
{
  "status": "failed",
  "accepted": false,
  "paymentStatus": "not_charged",
  "failure": "idempotency_conflict",
  "message": "Idempotency-Key was already used for a different appreciation request."
}
```

Failure status mapping:

- `402` means `insufficient_funds`.
- `409` means the idempotency key was reused for a different request.
- `422` means a safety, eligibility, moderation, recipient, room, or deferred/offline guard blocked the request.
- `400` remains reserved for malformed request fields such as invalid UUID v4 idempotency keys, unsupported currency, or invalid amount bounds.

Clients must not display backend safety reason codes. Mobile should use calm generic safety-blocked copy.

## Healthcare Safety

Appreciation must not:

- change NestReel ranking or feed order
- affect recommendations, discovery reach, or visibility
- expose recipient earnings totals in patient flow
- disclose sender identity to the recipient
- queue offline financial requests
- target peers, storefronts, merchants, or unsafe content
