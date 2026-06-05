# LifeNest UI File Ownership

Date: 2026-05-26
Owner: Codex local verification for Claude UI/UX handoff
Status: ACTIVE
Last verification command: `rg --files apps/mobile/lib apps/mobile/test docs`
Unresolved blockers: exact generated-route ownership is pending full router decision; the lightweight 80-route dispatcher is active for preview and QA.

## Canonical Mobile Source Root

`apps/mobile/lib`

Confidence: high.

## UI Thread Ownership

| Thread | Area | Confirmed paths |
| --- | --- | --- |
| UI-1 | Tokens and components | `apps/mobile/lib/design/**`, `packages/design-system/**`, `apps/mobile/lib/core/theme.dart` |
| UI-2 | Shell and navigation | `apps/mobile/lib/core/navigation/**`, `apps/mobile/lib/navigation/**` |
| UI-3 | District homes/feed | `apps/mobile/lib/features/home/**`, `apps/mobile/lib/features/feed/**`, `apps/mobile/lib/features/discovery/**`, district feature folders |
| UI-4 | Live and support | `apps/mobile/lib/features/live/**`, `apps/mobile/lib/features/livestream/**`, `apps/mobile/lib/features/rooms/**`, `apps/mobile/lib/features/support/**`, `apps/mobile/lib/features/community/**` |
| UI-5 | Replays and creator | `apps/mobile/lib/features/replays/**`, `apps/mobile/lib/features/creator/**`, `apps/mobile/lib/features/creator_dashboard/**`, `apps/mobile/lib/features/creator_economy/**`, `apps/mobile/lib/features/creator_studio/**` |
| UI-6 | Wallet, payments, commerce | `apps/mobile/lib/features/wallet/**`, `apps/mobile/lib/features/tipping/**`, `apps/mobile/lib/features/storefronts/**` |
| UI-7 | MedSphere and search | `apps/mobile/lib/features/consultations/**`, `apps/mobile/lib/features/hospitals/**`, `apps/mobile/lib/features/laboratories/**`, `apps/mobile/lib/features/professionals/**`, `apps/mobile/lib/features/search/**` |
| UI-8 | Trust, analytics, notifications | `apps/mobile/lib/features/moderation/**`, `apps/mobile/lib/features/trust/**`, `apps/mobile/lib/features/analytics/**`, `apps/mobile/lib/features/notifications/**` |
| UI-9 | Accessibility and QA | `apps/mobile/test/**`, `apps/mobile/test/goldens/**`, `docs/UI_ACCEPTANCE_CHECKLIST.md`, `docs/UI_AUDIT.md` |
| UI-10 | Docs and previews | `docs/UI_*.md`, `docs/claude/screenshots/**`, `docs/claude/browser-screenshots/**` |
| UI-11 | Wave preview shells | `apps/mobile/lib/features/wave3/**`, `apps/mobile/lib/features/wave4/**`, `apps/mobile/lib/features/wave5/**`, `apps/mobile/lib/features/wave6/**`, `apps/mobile/lib/features/preview/**` |
| UI-12 | Widget/golden tests | `apps/mobile/test/**`, except generated failure artifacts |

## Shared Files

These require parent-thread coordination before edits:

- `apps/mobile/pubspec.yaml`
- `apps/mobile/lib/main.dart`
- any future root router file
- global provider registry files
- global theme export files
- package manifests
- canon/check scripts
- CI files
- `scripts/run-mobile-ui-checks.mjs`
- `scripts/check-mobile-web-preview.mjs`

## Backend-Owned Zones

UI workers must not edit:

- backend API implementation files
- Prisma schema and database models
- queue workers
- infrastructure configs
- server-side payment logic
- server-side auth/JWT logic

## Current Ownership Gaps

| Gap | Status |
| --- | --- |
| `apps/mobile/pubspec.yaml` | Present; dependency additions require explicit justification |
| Global router | Full router package not confirmed; active lightweight dispatcher covers 80 routes for preview and QA |
| Generated route files | None confirmed |
| External state package | Not confirmed |
