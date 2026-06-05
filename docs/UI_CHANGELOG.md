# LifeNest UI Changelog

Date: 2026-05-26
Owner: UI Docs worker
Status: ACTIVE
Last verification command: targeted `rg` stale-phrase checks for routing, screenshot, preview, and approval wording
Unresolved blockers: full router package selection remains open; product/legal/clinical/safeguarding approvals for sensitive flows remain blockers. Claude screenshot sync/check and strict web preview checks are available.

## Enforcement

Every implementation pass must record changed files, checks, blockers, backend dependencies, risk updates, and screenshot/preview status here before the next wave begins.

## Stale UI Docs Audit - 2026-05-26 - Dispatcher And Preview Check Alignment

### Files Changed

- `docs/UI_SCREEN_INVENTORY.md` - Added the active 80-route dispatcher summary, effective 22/40/18 split, and current screenshot/web-preview verification wording.
- `docs/UI_DEEP_LINKS.md` - Clarified stored registry status versus effective runtime status and documented the 22 scaffolded, 40 planned route-preview, and 18 review-gated placeholder routes.
- `docs/UI_IMPLEMENTATION_GATES.md` - Added Claude screenshot sync, Claude screenshot check, strict web preview check, and effective dispatcher counts.
- `docs/UI_ACCEPTANCE_CHECKLIST.md` - Added acceptance rows for the active dispatcher, 22/40/18 split, Claude screenshot sync/check, and strict web preview check.
- `docs/UI_AUDIT.md` - Updated routing and preview evidence to reflect the active dispatcher and available screenshot/web checks.
- `docs/UI_BLOCKERS.md` - Kept full router and sensitive-flow approvals open while marking deterministic screenshot review and strict web reachability checks as available.
- `docs/UI_FILE_OWNERSHIP.md` - Clarified that generated route ownership is still pending full router selection while the lightweight dispatcher is active.
- `docs/UI_SCREEN_BIBLE.md` - Removed the stale mobile-manifest blocker and noted the effective dispatcher split.
- `docs/claude/CLAUDE_REVIEW_PACKET.md` - Added the 22/40/18 route split to the Claude review handoff.
- `docs/UI_CHANGELOG.md` - Recorded this docs-only audit.

### Checks Run

- Targeted `rg` stale-phrase checks for old router, route-preview, screenshot harness, and approval wording.
- Targeted `rg` checks for the required current phrases: 80-route dispatcher active, 22 scaffolded routes, 40 planned route-preview routes, 18 review-gated placeholders, Claude screenshot sync/check, and strict web preview check.

### Blockers

- Full router package selection remains open.
- Product/legal/clinical/safeguarding/regulatory approvals for NextGen, crisis/safety, clinical, prescription, parent/guardian, and regulated product surfaces remain blockers, not completed work.
- Backend wiring, approval-state unlocking, and production analytics for route usage remain outside this docs-only pass.

## Docs Status/Governance Sync - 2026-05-25 - Worker A2

### Files Changed

- `docs/UI_SCREEN_INVENTORY.md` - Clarified Wave 2-6 static shell status, 80-screen route metadata coverage, shell/golden evidence, and the distinction between route metadata and full router ownership.
- `docs/UI_ACCEPTANCE_CHECKLIST.md` - Marked route metadata coverage as implemented and tightened Wave 5/6 wording so clinical, prescription, crisis, NextGen, and parent flows remain review-gated placeholders.
- `docs/UI_AUDIT.md` - Added the 80-screen route registry to routing evidence and preserved the full-router blocker.
- `docs/UI_BLOCKERS.md` - Updated screenshot, router, and sensitive-flow blockers to match current implementation.
- `docs/UI_CHANGELOG.md` - Recorded this docs-only governance sync.

### Checks Run

- `node scripts\check-canon.mjs` - passed.
- `Select-String` row count sanity check - `docs/UI_SCREEN_INVENTORY.md` has 80 `S###` rows and `docs/UI_SCREEN_BIBLE.md` has 80 `S###` rows.
- Targeted `rg -P` canon guard for non-canonical provider/monetization/store-tip wording in the five governance docs - no forbidden hits.
- `flutter test test\lifenest_route_registry_test.dart` from `apps/mobile` - passed.

### Blockers

- Full router selection remains open; route registry metadata is implemented but does not assign release route ownership.
- Live browser capture is optional; Flutter goldens cover the runnable shell at 360x800, 768x1024, and 1280x900, with Claude screenshot sync/check and strict web preview reachability available.
- NextGen, crisis/safety, clinical, prescription, and parent/guardian flows remain review-gated placeholders.

### Canon Preserved

- Payment provider copy remains Korapay/Paystack only.
- Monetization copy remains Tips/Tipping.
- Vively spelling remains canonical.
- Storefront governance continues to block store Tips/Tipping controls.

## Waves 2-6 Static UI Expansion - 2026-05-25 - Home, Product Waves, And Verification

### Files Changed

- `apps/mobile/lib/core/navigation/lifenest_route_registry.dart` - Added 80-screen route metadata, deep-link fallback metadata, review-gate metadata, and canonical term metadata.
- `apps/mobile/lib/features/home/ui/home_feed_shell.dart` - Added Wave 2 Home Feed shell with district rail, featured banner, mixed For You cards, live rooms, groups, topics, courses, creator suggestions, and state coverage.
- `apps/mobile/lib/features/wave3/ui/community_learning_shells.dart` - Added Wave 3 district, rooms, support groups, courses, replay, and shared state preview shell.
- `apps/mobile/lib/features/wave4/ui/commerce_creator_shells.dart` - Added Wave 4 creator dashboard, analytics, room rental, wallet, Tips/Tipping, payouts, subscriptions, storefront, product, cart, checkout, KYC, and payment state shell.
- `apps/mobile/lib/features/wave5/ui/healthcare_shells.dart` - Added Wave 5 healthcare directory, practitioner, booking, consultation, prescriptions placeholder, labs, hospitals, pharmacies, and regulatory state shell.
- `apps/mobile/lib/features/wave6/ui/operations_profile_shells.dart` - Added Wave 6 moderation, crisis placeholder, notifications, profile, DMs, saved library, creator tools, orders, reviews, appeals, parent placeholder, and admin/operator dashboard shell.
- `apps/mobile/lib/features/preview/ui/wave_preview_hub.dart` - Added lightweight in-app Wave 4-6 index for the Profile destination without importing heavy standalone wave shells into the app shell.
- `apps/mobile/lib/navigation/app_shell.dart` - Wired Home to `HomeFeedShell`, Rooms to the Wave 3 shell, and Profile to the lightweight Wave 4-6 preview hub.
- `apps/mobile/test/home_feed_shell_test.dart` - Added Wave 2 Home Feed widget coverage.
- `apps/mobile/test/wave3_shells_test.dart` through `apps/mobile/test/wave6_shells_test.dart` - Added focused widget coverage for Wave 3-6 shells and canon-sensitive states.
- `apps/mobile/test/app_shell_test.dart` - Added navigation coverage for Wave 3 and the Wave 4-6 preview hub.
- `apps/mobile/test/lifenest_route_registry_test.dart` - Added route metadata coverage for all 80 screens, deep-link fallback, review-gated placeholders, and Korapay/Paystack plus Tips/Tipping terms.
- `apps/mobile/test/goldens/lifenest_shell_360x800.png`, `apps/mobile/test/goldens/lifenest_shell_768x1024.png`, and `apps/mobile/test/goldens/lifenest_shell_1280x900.png` - Regenerated shell screenshots for the Wave 2 Home Feed.

### Checks Run

- `dart format` on touched mobile Dart files - passed.
- `flutter test test\home_feed_shell_test.dart test\wave4_shells_test.dart test\wave5_shells_test.dart` - passed.
- `flutter test test\wave3_shells_test.dart` - passed.
- `flutter test test\wave6_shells_test.dart` - passed.
- `flutter test test\app_shell_test.dart` - passed.
- `flutter test test\lifenest_route_registry_test.dart` - passed.
- `flutter test --update-goldens test\app_shell_golden_test.dart` - passed.
- `flutter test` from `apps/mobile` - passed.
- `flutter analyze` from `apps/mobile` - passed.
- `node scripts\check-canon.mjs` - passed.
- `node scripts\verify-baseline.mjs` - passed.
- `npm run check` - passed with existing environment skips for incomplete Node/API dependencies and unavailable Docker CLI.

### Blockers

- BLOCK-004 remains open for full router selection; the lightweight route dispatcher is now active for preview and QA.
- Heavy Wave 4-6 standalone shells remain verified by focused widget tests and are indexed in-app through a lightweight hub to keep the runnable app shell stable.

### Backend Dependencies Updated

- No new backend route invented. Wave 2-6 shells use static preview data and preserve backend dependency docs for ranking, media, commerce, healthcare, admin, and review-gated flows.

### Risk Register Updated

- NextGen, crisis/safety, healthcare, prescription, parent/guardian, regulatory, and financial flows remain explicitly placeholder/review-gated in UI copy.
- Storefront surfaces do not expose store Tips/Tipping controls; Tips/Tipping remains creator-facing only.

### Screenshots / Previews

- Regenerated Flutter golden artifacts at 360x800, 768x1024, and 1280x900 for the upgraded shell and Home Feed.

## Wave 1.0 - 2026-05-25 - Runnable Flutter Foundation And Shell Integration

### Files Changed

- `apps/mobile/pubspec.yaml` - Added minimal Flutter app manifest with local design-system path dependency.
- `packages/design-system/pubspec.yaml` - Added minimal Flutter package manifest for shared tokens and districts.
- `apps/mobile/lib/main.dart` - Added app entrypoint and `MaterialApp` wiring.
- `apps/mobile/lib/core/theme.dart` - Registered the default district `ThemeExtension`.
- `apps/mobile/lib/core/config/lifenest_ui_config.dart` - Added canonical district, payment provider, and Tips/Tipping config.
- `apps/mobile/lib/core/config/lifenest_district_theme.dart` - Added district theme extension backed by `DistrictRegistry`.
- `apps/mobile/lib/core/layout/lifenest_breakpoints.dart` - Centralized compact, medium, and expanded breakpoints.
- `apps/mobile/lib/core/state/lifenest_ui_state.dart` - Added shared UI state models.
- `apps/mobile/lib/core/widgets/lifenest_primitives.dart` - Added reusable buttons, chips, cards, badges, skeletons, state panels, and request controls.
- `apps/mobile/lib/core/navigation/lifenest_navigation_shell.dart` - Upgraded shell with responsive rail/bottom navigation, district switcher, header slots, offline banner slot, and safety placeholder entry.
- `apps/mobile/lib/navigation/app_shell.dart` - Wired the runnable shell to canonical tabs, district selection, search preview, FYP preview, rooms, and profile surfaces.
- `apps/mobile/lib/features/search/ui/global_search_shell.dart` - Added static Global Search preview shell.
- `apps/mobile/lib/features/feed/ui/fyp_reels_shell.dart` - Added static FYP/Reels preview shell and card variants.
- `apps/mobile/lib/features/onboarding/ui/onboarding_skeletons.dart` - Added static onboarding preview skeletons.
- `apps/mobile/test/app_shell_test.dart` - Added widget coverage for shell destinations, search entry, district switching, and FYP entry.
- `apps/mobile/test/app_shell_golden_test.dart` - Added screenshot/golden coverage for 360x800, 768x1024, and 1280x900.
- `apps/mobile/test/goldens/lifenest_shell_360x800.png` - Generated mobile shell layout screenshot.
- `apps/mobile/test/goldens/lifenest_shell_768x1024.png` - Generated tablet shell layout screenshot.
- `apps/mobile/test/goldens/lifenest_shell_1280x900.png` - Generated desktop shell layout screenshot.
- `apps/mobile/web/index.html` and `apps/mobile/web/manifest.json` - Added minimal web preview scaffold.
- `scripts/verify-baseline.mjs` - Updated mobile navigation baseline to Home, Districts, Feed, Rooms, and Profile.
- `scripts/run-flutter-analyze-if-available.mjs` - Added retry handling for analyzer-server crashes that produce no analyzer findings.
- `docs/UI_AUDIT.md`, `docs/UI_BLOCKERS.md`, `docs/UI_ACCEPTANCE_CHECKLIST.md`, and `docs/UI_COMPONENT_SYSTEM.md` - Updated implementation gates and component status.

### Checks Run

- `flutter pub get` from `apps/mobile` - passed.
- `flutter analyze` from `apps/mobile` - passed.
- `flutter test` from `apps/mobile` - passed.
- `flutter test --update-goldens` from `apps/mobile` - passed.
- `dart format` on touched mobile Dart files - passed.
- `node scripts\check-canon.mjs` - passed.
- `node scripts\verify-baseline.mjs` - passed.
- `npm run check` - passed; Docker, contracts, and API typechecks used existing skip paths because local dependencies/tooling are incomplete.

### Blockers

- BLOCK-001 and BLOCK-002 resolved.
- BLOCK-003 resolved for Wave 1 through Flutter golden artifacts at the required sizes; current handoff uses deterministic goldens, Claude screenshot sync/check, and strict web preview reachability.
- BLOCK-004 remains open for full router package selection; the lightweight dispatcher now covers preview and QA routing.

### Backend Dependencies Updated

- No new backend route invented. Static preview data remains local until existing repositories/contracts are wired.

### Risk Register Updated

- Guarded NextGen and safety surfaces remain placeholders. Clinical, legal, child-safety, and regulatory review gates are unchanged.

### Screenshots / Previews

- Generated Flutter golden artifacts at 360x800, 768x1024, and 1280x900. A live web preview also rendered once at `http://127.0.0.1:8094`, but fixed-size browser captures were unreliable because Flutter web debug reloads are slow in this local environment.

## Wave 0.1 - 2026-05-25 - Sanitized Screen Bible Ingestion

### Files Changed

- `docs/UI_SCREEN_BIBLE.md` - Added concise sanitized 80-screen Bible with canonical district, provider, and Tips/Tipping language.
- `docs/UI_SCREEN_INVENTORY.md` - Expanded to list all 80 screens grouped by waves.
- `docs/UI_BACKEND_DEPENDENCIES.md` - Expanded dependencies for FYP ranking, video metadata, upload limits, parent/guardian policy, deep links, notification routing, admin dashboards, payout review, appeals, healthcare directories, NextGen, parental consent, crisis, prescriptions, herbal regulatory wording, DMs, health content, and financial flows.
- `docs/UI_RISK_REGISTER.md` - Expanded risk coverage for the same policy, safety, privacy, healthcare, financial, and trust surfaces.
- `docs/UI_CHANGELOG.md` - Recorded this UI Docs pass.

### Checks Run

- `node scripts\check-canon.mjs` - passed.
- Screen row sanity check - `docs/UI_SCREEN_BIBLE.md` has 80 `S###` rows and `docs/UI_SCREEN_INVENTORY.md` has 80 `S###` rows.

### Blockers

- BLOCK-001 - `apps/mobile/pubspec.yaml` missing.
- BLOCK-002 - Runtime screenshots remain blocked because the mobile app launch path cannot be verified in this pass.
- BLOCK-003 - Product/legal/clinical/safeguarding/payments reviewer decisions are required before final copy on guarded flows.

### Backend Dependencies Updated

- DEP-001 through DEP-024 now cover ranking, media, uploads, consent, deep links, notification routing, admin dashboards, payouts, appeals, healthcare directories, NextGen, crisis, prescriptions, regulatory wording, DMs, health content, and financial flows.

### Risk Register Updated

- RISK-001 through RISK-022 now cover ranking, media, uploads, parent/guardian policy, deep links, notifications, admin dashboards, payouts, appeals, healthcare directories, NextGen, parental consent, crisis, prescriptions, regulatory wording, DMs, health content, financial flows, provider availability, support anonymity, storefront Tips boundaries, and video consultations.

### Screenshots / Previews

- Blocked: documentation-only pass; runtime preview remains blocked by missing mobile manifest.

## Wave 0 - 2026-05-25 - Claude Template Bundle Integrated Locally

### Files Changed

- `docs/UI_AUDIT.md` - Local Wave 0 audit with CONDITIONAL PASS verdict.
- `docs/UI_IMPLEMENTATION_GATES.md` - Source-only implementation gates.
- `docs/UI_FILE_OWNERSHIP.md` - Repo-verified file ownership map.
- `docs/UI_BACKEND_DEPENDENCIES.md` - Codex handoff queue.
- `docs/UI_RISK_REGISTER.md` - UI risk register.
- `docs/UI_CHANGELOG.md` - This changelog.
- `docs/UI_ACCEPTANCE_CHECKLIST.md` - Acceptance gates for UI waves.
- `docs/UI_DEEP_LINKS.md` - Deep-link intent schema.
- `docs/UI_FAILURE_STATES.md` - Failure-state matrix.
- `docs/UI_SCREEN_INVENTORY.md` - Initial screen inventory.
- `docs/UI_COMPONENT_SYSTEM.md` - Component and theme inventory.
- `docs/UI_BLOCKERS.md` - Non-backend blockers.

### Checks Run

- `flutter --version` - passed; Flutter 3.41.4 stable.
- `dart --version` - passed; Dart 3.11.1 stable.
- `flutter analyze` from `apps/mobile` - failed; Flutter package imports cannot resolve without a manifest/dependency context.
- `node scripts\verify-baseline.mjs` - passed.
- `node scripts\check-canon.mjs` - initially failed only because raw temporary Claude templates included forbidden examples; expected to pass after temp folder removal.

### Blockers

- BLOCK-001 - `apps/mobile/pubspec.yaml` missing.
- BLOCK-002 - Flutter analyzer cannot resolve `package:flutter/material.dart`.
- BLOCK-003 - Runtime screenshots blocked because app launch cannot be verified.

### Backend Dependencies Updated

- DEP-001 through DEP-007 initialized in `docs/UI_BACKEND_DEPENDENCIES.md`.

### Risk Register Updated

- RISK-001 through RISK-007 initialized in `docs/UI_RISK_REGISTER.md`.

### Screenshots / Previews

- Blocked: app cannot be launched or analyzed until Flutter manifest/dependency context is restored.

### Notes

- Execution mode: CONDITIONAL PASS.
- Claude's raw template files were not copied verbatim because they contained forbidden example terms. The final docs are sanitized and repo-verified.
