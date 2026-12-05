# LifeNest UI Release Gate - 2026-12-05 Care Unlock

Status: conditional pass after care-surface unlock
Owner: mobile care unlock

## Verified

- Route split is now `85 scaffolded / 0 planned previews / 0 review-gated`.
- All 18 former review gates are cleared; `LockedCareStatusScreen` is no longer the dispatch path for care routes.
- Focused Flutter suites passed: registry, dispatcher, wave1 onboarding, wave5 member shells, NextGen home, wave12/13 crisis and leftover shells (64 tests).

## What this unlock finished

- Unrestricted NextGen home, district picker, and non-blocking parent/guardian settings.
- HerbalNest home and product detail with unrestricted seller claim copy on catalog data.
- MedSphere home, consultation directory/book/detail, facilities directory/profile, content detail.
- Prescription detail via consultation prescription-list scan; Nest cancel lifecycle wired (no separate sign endpoint).
- Clinician video lobby/session using `rooms/consult-{id}/media-token` with session chrome when LiveKit SDK is absent.
- Crisis support with Nigeria destinations (112/199, SURPIN, MANI, related helplines), dial/open announcements, and escalation via danger triage → moderation analyze → local log.
- Leftover polish: splash, auth welcome, deep-link fallback, moderator queue, verification appeal, moderation case detail, admin dashboard.

## Remaining honesty / API limits

- No dedicated crisis destinations API; destinations are curated client-side.
- No prescription GET-by-id; detail resolves by scanning consultation prescription lists.
- Video session has no LiveKit SDK attach yet; token request and session controls still ship.
- NextGen/HerbalNest district home Nest paths may still fall back to bundled seeds when backend homes are absent.
- Payment settlement, Wasm dry-run warnings, and production Postgres/Redis/worker runtime remain outside this UI unlock.
