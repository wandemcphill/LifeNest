# NestReel API Contract

Status: current backend contract snapshot for mobile/backend parity.

NestReel is an educational health media surface. Responses must preserve healthcare safety language, avoid diagnostic claims, keep misinformation amplification blocked, and expose only public moderation/visibility summaries.

## Routes

| Route | Purpose |
| --- | --- |
| `GET /nestreel/policy` | Returns safety and visibility policy constants. |
| `GET /nestreel/feed` | Returns a category-scoped vertical feed of public reel items. |
| `GET /nestreel/reels/:id/edges` | Returns vertical, horizontal, and depth navigation rails for one reel. |
| `POST /nestreel/reels/:id/actions` | Records a visibility action through NestPulse-aware safety controls. |

Durable wallet-backed creator appreciation is not a NestReel ranking/action endpoint. Mobile appreciation should use `POST /tipping/appreciations`; see `docs/nestreel/APPRECIATION_API_CONTRACT.md`.

## Request Headers

`POST /nestreel/reels/:id/actions` accepts:

| Header | Required | Behavior |
| --- | --- | --- |
| `Idempotency-Key` | No | Preferred duplicate-action key. The controller trims it and forwards it to the service. |

Safe fallback for clients that cannot send custom headers:

```json
{
  "action": "save",
  "idempotencyKey": "client-generated-stable-key"
}
```

If both are present, `Idempotency-Key` wins. The body fallback is still part of the contract for mobile retries and offline replay queues.

## Policy Response

`GET /nestreel/policy` returns:

```json
{
  "maxDurationSeconds": 180,
  "verticalSwipe": "same_contextual_category",
  "horizontalSwipe": "adjacent_wellness_category",
  "poweredBy": "nestpulse",
  "monetaryActionsAffectRanking": false,
  "boosting": "server_rejected_non_ranking",
  "misinformationAmplification": "blocked",
  "trustGate": {
    "minimumTrustScore": 0.55,
    "minimumEducationalValue": 0.5,
    "creatorVerificationRequired": true
  },
  "ai": {
    "diagnosticLanguageAllowed": false,
    "confidenceIndicatorsRequired": true,
    "professionalEscalationRequired": true
  }
}
```

## Feed Response

`GET /nestreel/feed?category=vively&cursor=0&limit=10` returns:

```json
{
  "strategy": "vertical_contextual_continuity",
  "category": "vively",
  "generatedAt": "2026-06-01T00:00:00.000Z",
  "maxDurationSeconds": 180,
  "nextCursor": "10",
  "items": []
}
```

`nextCursor` is omitted when there are no more items. Clients should treat it as an opaque string even though the current service uses numeric offsets.

## Feed Item

Public feed items contain:

- `id`
- `title`
- `caption`
- `category`
- `adjacentCategory`
- `durationSeconds`
- `creator`
- `tags`
- `thumbnailTone`
- `mediaUrl`
- `aiConfidence`
- `aiConfidenceDisclosure`
- `professionalEscalationAvailable`
- `moderation`
- `visibility`

`aiConfidenceDisclosure` and `mediaUrl` are optional. Current API responses may omit `aiConfidenceDisclosure`; mobile clients must not require it.

## Moderation Summary

`moderation` is a public safety summary:

```json
{
  "status": "approved",
  "healthClaimReviewRequired": false,
  "amplificationAllowed": true,
  "publicLabel": "Wellness Mentor"
}
```

Allowed statuses are `approved`, `review_required`, `rejected`, and `escalated`.

Do not expose numeric misinformation risk, raw moderation cases, audit ids, ranker gate failures, thresholds, reason codes, or private reviewer data in NestReel responses.

## Visibility

`visibility` is a public-safe ordering summary only:

```json
{
  "poweredBy": "nestpulse",
  "ordering": "healthcare_safety_ranked"
}
```

Forbidden public fields include `auditReasons`, `exclusionReasons`, `normalizedSignals`, `ranker`, `rawScore`, `scoreBreakdown`, `seed`, `moderationCaseId`, `auditLogId`, numeric misinformation risk, visibility scores, visibility signals, visibility reasons, tip totals, boost counts, action amounts, wallet state, and creator earnings.

## Edges Response

`GET /nestreel/reels/:id/edges` returns:

```json
{
  "reelId": "reel-vively-hydration",
  "category": "vively",
  "verticalContext": [],
  "leftAlternative": [],
  "rightAdjacent": [],
  "depthChildren": [],
  "rules": {
    "verticalSwipe": "same_contextual_category",
    "horizontalSwipe": "adjacent_wellness_category",
    "misinformationAmplification": "blocked"
  }
}
```

All arrays contain public feed items.

## Action Request

`POST /nestreel/reels/:id/actions` accepts:

```json
{
  "action": "save",
  "amount": 0,
  "userId": "user-123",
  "idempotencyKey": "client-generated-stable-key"
}
```

Public allowed actions are `like`, `save`, `completion`, `tip`, and `report`. If `action` is omitted, the current backend defaults to `like`.

`tip` remains a legacy/internal appreciation-economy action vocabulary and does not change NestReel rank candidates, feed order, visibility summaries, or public ranking metadata. Durable wallet-backed mobile appreciation must use `POST /tipping/appreciations` with `Idempotency-Key`; `POST /nestreel/reels/:id/actions` is not the durable payment endpoint. `boost` is not a public NestReel action. Legacy `boost` payloads are parsed only to return `accepted: false` and are rejected by NestReel before NestPulse recording, persistence, ranking, or feed mutation.

## Action Response

```json
{
  "reelId": "reel-vively-hydration",
  "action": "save",
  "accepted": true,
  "visibility": {},
  "moderation": {},
  "notification": {
    "type": "creator_action",
    "title": "NestReel save",
    "body": "Someone engaged with your reel."
  }
}
```

`notification` is optional and is omitted for actions that do not notify creators or are safety-blocked.

## Idempotency Behavior

- Preferred key: `Idempotency-Key` header.
- Fallback key: `body.idempotencyKey`.
- Header key takes precedence over body key.
- Same-process duplicate keys return the cached action result.
- If NestPulse reports an already persisted action id after restart, NestReel suppresses duplicate local mutation.
- Clients should generate stable keys per user, reel, action, and retry attempt intent.

## Healthcare Safety Language

Mobile copy must preserve these backend meanings:

- NestReel is educational, not diagnostic.
- Medical misinformation amplification is blocked.
- Health-claim reels require professional escalation availability.
- Monetary appreciation and boost attempts do not affect ranking, discovery order, feed visibility, or ranker audit paths.
- Confidence indicators are support signals, not diagnostic certainty.
