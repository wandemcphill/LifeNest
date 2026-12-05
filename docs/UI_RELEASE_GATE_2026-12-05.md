# LifeNest UI Release Gate - 2026-12-05

Status: conditional pass after care-surface unlock
Owner: mobile care unlock

Superseded detail: see `UI_RELEASE_GATE_2026-12-05-care-unlock.md`.

## Verified

- Route split is now `85 scaffolded / 0 planned previews / 0 review-gated`.
- All 18 former review gates are cleared; care routes no longer dispatch through `LockedCareStatusScreen`.
- Focused Flutter suites passed for registry, dispatcher, wave1 onboarding, wave5 member shells, NextGen home, and wave12/13 crisis/leftover shells.

## What this unlock finished

- Unrestricted NextGen, parent/guardian settings, and HerbalNest storefront surfaces.
- MedSphere + consultation directory/book/detail, facilities, content detail.
- Prescription detail with Nest cancel lifecycle (no separate sign endpoint in contracts).
- Clinician video lobby/session via rooms media-token (session chrome without LiveKit SDK attach).
- Crisis support with curated Nigeria destinations, dial/open, and triage → moderation escalation.
- Leftover splash/welcome/fallback/moderation/admin shells promoted off planned/generic AppShell.

## Remaining honesty / API limits

- No dedicated crisis destinations API; destinations are curated client-side.
- No prescription GET-by-id; detail resolves by scanning consultation prescription lists.
- No prescription sign endpoint; cancel is the live lifecycle write path.
- Video has media-token + session controls; LiveKit SDK attach is not shipped.
- Payment settlement, Wasm dry-run warnings, and production Postgres/Redis/worker runtime remain outside this UI unlock.
