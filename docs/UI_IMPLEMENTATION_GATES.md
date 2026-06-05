# LifeNest UI Implementation Gates

Date: 2026-05-26
Owner: Codex local verification for Claude UI/UX handoff
Status: ACTIVE
Last verification command: `npm run check:mobile-ui`, `npm run check`,
and `npm run check:mobile-web:strict`
Unresolved blockers: full router package selection and release approval for
sensitive NextGen, crisis, clinical, prescription, and parent/guardian surfaces.
Runtime deep-link dispatch is active through the lightweight route registry.
Effective dispatcher coverage is 80 routes: 22 scaffolded routes, 40 planned
route-preview routes, and 18 review-gated placeholders.

## Gate Summary

| Gate | Status | Notes |
| --- | --- | --- |
| Wave 0 audit | PASS | Source tree, canon, and local baseline checks are present |
| Wave 1 foundation | PASS | Flutter manifest, theme, navigation shell, primitives, and UI config are runnable |
| Wave 2 product screens | PASS | Home feed, global search, FYP/reels shell, and commerce/live preview states are represented |
| Wave 3 live/support/replay/creator | PASS | District homes, rooms, support groups, replays, and course shells are represented |
| Wave 4 wallet/storefront/commerce | PASS | Creator, analytics, room rental, wallet, Tips, payouts, storefront, cart, and checkout shells are represented |
| Wave 5 healthcare/trust | CONDITIONAL PASS | Healthcare shells are represented; clinical and prescription behavior remains review-gated |
| Wave 6 operations/settings | CONDITIONAL PASS | Operations/profile/admin shells are represented; crisis and parent surfaces remain placeholders |

## Runtime Rules

Flutter source claims must be backed by runnable checks from `apps/mobile`.
Accepted commands:

- `flutter pub get`
- `flutter analyze`
- `flutter test`
- `npm run check:mobile-ui`
- `npm run check:mobile-web` after the preview server is already running
- `npm run check:mobile-web:strict` when the preview server must be reachable
- `node scripts/sync-claude-screenshots.mjs` to refresh Claude handoff screenshots from Flutter goldens
- `npm run check:claude-screenshots` after goldens are regenerated
- `npm run check`

Do not claim backend-wired production behavior for static preview shells.

## State Management Decision

Current state: custom lightweight providers in
`apps/mobile/lib/core/providers/lifenest_providers.dart`.

Decision: new source-only code should use simple view models and the existing provider pattern until a manifest confirms a package strategy.

## Routing Decision

Current state: navigation shell exists, deep-link metadata is tracked in
documentation, and the lightweight route registry dispatches all 80 screens.
The effective split is 22 scaffolded routes, 40 planned route-preview routes,
and 18 review-gated placeholders. Scaffolded routes open concrete shells,
planned routes open the reusable route-preview prototype surface, and
review-gated routes stay locked or neutral until approvals are complete.

Decision: keep the lightweight dispatcher until a full router package is
explicitly approved. Do not claim release-ready behavior for static preview
surfaces.

## Rule Priority

1. LifeNest canon and forbidden terminology.
2. Safety, legal, clinical, and privacy controls.
3. Backend and contract ownership boundaries.
4. Wave gates unless the user explicitly records a gate override.
5. Latest explicit user instruction.
6. File ownership rules.
7. Visual polish goals.
