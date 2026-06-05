# LifeNest UI Audit

Date: 2026-05-26
Owner: Codex local verification for Claude UI/UX handoff
Status: PASS
Execution mode: runnable Flutter foundation plus Wave 2-6 static UI implementation
Last verification command: `node scripts\check-canon.mjs` - passed after docs governance sync
Unresolved blockers: full router package selection and sensitive-flow approvals remain open. Live web reachability is verified separately with `npm run check:mobile-web:strict`; deterministic Flutter goldens remain the screenshot source of truth.

## Verdict

Wave 0 through Wave 6 static UI work is now a PASS for local Flutter execution. The canonical mobile source tree is present, the Flutter manifest exists, package resolution works, analyzer resolves Flutter imports successfully, and focused widget coverage verifies the Wave 2-6 preview shells and canon-sensitive states.

## Canonical Paths

| Item | Result |
| --- | --- |
| Repo | `C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged` |
| Mobile source tree | `apps/mobile/lib` |
| Confidence | High |
| Evidence | Contains `core`, `design`, `features`, `navigation`, and `shared` source folders |
| Design package | `packages/design-system` |
| Flutter manifest | Present at `apps/mobile/pubspec.yaml` |

## Tooling

| Check | Result |
| --- | --- |
| Flutter SDK | Flutter 3.41.4 stable |
| Dart SDK | Dart 3.11.1 stable |
| `flutter pub get` | Passed from `apps/mobile` |
| `flutter analyze` | Passed from `apps/mobile` |
| `flutter test` | Passed from `apps/mobile` |
| `flutter test --update-goldens` | Passed from `apps/mobile`; generated 360x800, 768x1024, and 1280x900 shell artifacts |
| `node scripts/check-canon.mjs` | Passed after raw temporary template folder is removed |
| `node scripts/verify-baseline.mjs` | Passed |
| `npm run check` | Passed with dependency/Docker/typecheck skips where local dependencies are incomplete |
| `npm run check:claude-screenshots` | Available; verifies 6 synced Claude screenshot PNGs |
| `npm run check:mobile-web:strict` | Available; verifies strict preview reachability when the web-server is running |

## Mobile Structure

Confirmed top-level mobile source folders:

- `apps/mobile/lib/core`
- `apps/mobile/lib/design`
- `apps/mobile/lib/features`
- `apps/mobile/lib/navigation`
- `apps/mobile/lib/shared`

Confirmed feature folders include:

- `analytics`
- `appointments`
- `auth`
- `community`
- `consultations`
- `creator`
- `creator_dashboard`
- `creator_economy`
- `creator_studio`
- `discovery`
- `districts`
- `feed`
- `fitcircle`
- `herbalnest`
- `home`
- `hospitals`
- `laboratories`
- `live`
- `livestream`
- `moderation`
- `nextgen`
- `notifications`
- `professionals`
- `replays`
- `rooms`
- `search`
- `settings`
- `storefronts`
- `support`
- `thrivemen`
- `tipping`
- `trust`
- `verification`
- `Vively`
- `wallet`

## Routing And Navigation

No full router package was selected. Existing navigation is source-level shell/navigation code plus an active 80-route metadata registry and lightweight dispatcher:

- `apps/mobile/lib/core/navigation/lifenest_navigation_shell.dart`
- `apps/mobile/lib/core/navigation/lifenest_route_registry.dart`
- `apps/mobile/lib/core/navigation/lifenest_route_dispatcher.dart`
- `apps/mobile/lib/navigation/app_shell.dart`

`apps/mobile/test/lifenest_route_registry_test.dart` verifies the 80-screen map, selected deep-link resolutions, fallback handling, sensitive review gates, and Korapay/Paystack plus Tips/Tipping canonical terms. `apps/mobile/test/lifenest_route_dispatcher_test.dart` verifies every registered route generates a sample location, scaffolded routes do not silently fall through, and planned/review-gated routes open the reusable route-preview prototype. The effective dispatcher split is 22 scaffolded routes, 40 planned route-preview routes, and 18 review-gated placeholders. A full router package can still replace the lightweight dispatcher later if explicitly approved.

## State Management

No Riverpod, Bloc, Provider package, or GetX dependency was confirmed. The current source uses a lightweight local provider/service-locator pattern:

- `apps/mobile/lib/core/providers/lifenest_providers.dart`

Decision for new source-only UI work: use simple view models and the existing local provider pattern until `pubspec.yaml` confirms a package strategy.

## Design System

Confirmed:

- `apps/mobile/lib/design/design_tokens.dart`
- `apps/mobile/lib/core/theme.dart`
- `packages/design-system/lib/tokens/lifenest_colors.dart`
- `packages/design-system/lib/themes/lifenest_theme.dart`
- `packages/design-system/lib/districts/district_registry.dart`
- `packages/design-system/lib/components/lifenest_card.dart`

Current district registry is present, and a Flutter `ThemeExtension` based DistrictTheme layer now exists at `apps/mobile/lib/core/config/lifenest_district_theme.dart`.

## API And Realtime Mirrors

Confirmed:

- `apps/mobile/lib/core/network/api_client.dart`
- `apps/mobile/lib/core/network/lifenest_api_contracts.dart`
- `apps/mobile/lib/core/network/lifenest_websocket_client.dart`
- repositories for wallet, search, live rooms, support groups, and replays

## Canon Scan

The raw Claude template extraction folder contained forbidden examples and was not copied into `docs`. Final docs must avoid exact non-canonical names and non-canonical monetization wording so `scripts/check-canon.mjs` remains green.

## Wave 2-6 Gate

Implemented and verified static UI shells:

- Wave 2: Home Feed plus existing Search, Onboarding, and FYP/Reels shells.
- Wave 3: District homes, rooms, support groups, courses, replay, and shared states.
- Wave 4: Creator, analytics, room rental, wallet, Tips/Tipping, payouts, subscriptions, storefront, product, cart, checkout, KYC, and payment states.
- Wave 5: Healthcare search, practitioner profile, consultation booking/room, prescriptions placeholder, tests/labs, hospitals, pharmacies, and regulatory placeholders.
- Wave 6: Moderation, crisis/safety placeholder, notifications, settings/profile, DMs, saved library, creator application, orders, reviews, uploads, course builder, storefront manager, appeals, parent placeholder, and admin/operator dashboards.

The live app shell exposes Wave 3 through Rooms and a lightweight Wave 4-6 index through Profile. Heavy Wave 4-6 standalone shells remain verified by focused widget tests to keep the main shell runnable and stable. The active dispatcher sends 40 planned route-preview routes and 18 review-gated placeholders through `apps/mobile/lib/features/route_previews/` surfaces so QA can inspect loading, empty, error, offline, locked, review-gate, backend-hint, and route-metadata states without implying production readiness.

Sensitive NextGen, crisis/safety, clinical, prescription, and parent/guardian flows remain review-gated placeholders in both UI copy and route metadata. They are implemented only as neutral shells/metadata until the relevant product, safeguarding, clinical, legal, and regulatory reviews are approved.

## Wave 1 Gate

Wave 1 foundation remains a runnable-source PASS with Flutter golden screenshot coverage. The web preview is strictly checkable on port 8094 when the Flutter web-server is running; fixed-size screenshot review continues to use Flutter goldens synced into `docs/claude/screenshots` with `node scripts/sync-claude-screenshots.mjs` and verified with `npm run check:claude-screenshots`.
