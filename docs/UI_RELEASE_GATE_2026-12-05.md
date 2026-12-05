# LifeNest UI Release Gate - 2026-12-05

Status: conditional pass after care unlock + Nest/admin parity
Owner: mobile + admin parity

Detail: `UI_RELEASE_GATE_2026-12-05-care-unlock.md`, `UI_RELEASE_GATE_2026-12-05-parity.md`.

## Verified

- Route split is scaffolded across S001–S091 with 0 review gates.
- AppShell opens NextGen/MedSphere/HerbalNest homes; unknown deep links use `DeepLinkFallbackScreen`.
- Nest DMs, district homes, analytics/search/consult/LiveKit parity, and admin console pages shipped.
- Prisma `20261205120000_direct_messages` applied on Supabase.
- Focused Flutter suites passed for registry, dispatcher, messages, and admin strip.

## What this unlock finished

- Unrestricted NextGen, parent/guardian settings, and HerbalNest storefront surfaces.
- MedSphere + consultation directory/book/detail, facilities, content detail, Rx issue/cancel.
- Clinician video lobby/session with LiveKit client attach after media-token.
- Crisis support with curated Nigeria destinations, real dial/open, and triage → moderation escalation.
- Admin console: hospitals, finance, rooms, escalations, reports (+ prior trust queues).
- Mobile S074 read-only ops strip with admin console deep links.

## Remaining honesty / API limits

- No dedicated crisis destinations API; destinations are curated client-side.
- No prescription GET-by-id; detail resolves by scanning consultation prescription lists.
- No prescription sign endpoint; issue/cancel are the live lifecycle write paths.
- Payment settlement still requires real Korapay/Paystack secrets/webhooks.
- Wasm and socket readiness are not green. Web transport no longer uses `dart:html` (`package:web` fetch), but `socket_io_client` still blocks wasm compilation. A successful JS web release is not a wasm artifact certification.
- Notification inbox taps mark items read against the API; badge refresh failures keep the last known unread count instead of fabricating zero.
- Admin rooms metrics are labeled process-local until a durable rooms source exists. WASM remains uncertified.
