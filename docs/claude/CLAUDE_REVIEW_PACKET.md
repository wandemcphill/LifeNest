# LifeNest Claude Review Packet

## Purpose

Claude Sonnet can review the current LifeNest UI prototype as an external design and architecture critic. Claude cannot edit this repository, so this packet is meant to be pasted or attached to Claude, then Codex can implement the accepted recommendations.

## Canon Rules To Enforce

- LifeNest canon overrides the Screen Bible.
- Vively spelling is canonical.
- Payment provider references must remain Korapay and Paystack only.
- Monetization language must remain Tips and Tipping only.
- Storefront and store surfaces must not expose Tips or Tipping controls.
- NextGen, parent/guardian, crisis/safety, clinical, prescription, and regulatory flows remain placeholders until expert/legal/clinical approval.

## What Changed In This Pass

- Added a runtime route dispatcher for the 80-screen UI registry.
- Current effective dispatcher split is 22 scaffolded routes, 40 planned route-preview routes, and 18 review-gated placeholders.
- Added a navigable Screen Map at `/routes`.
- Wired `MaterialApp` to use `onGenerateRoute` with an internal safe fallback.
- Added named-route entry points for search, notifications, cart, and the Screen Map.
- Moved the `Screen Map` tab to the first position in the preview hub for mobile discoverability.
- Applied the first Claude review fixes: route IDs are now constants, notification/profile/creator routes use concrete shells, analytics routes no longer borrow the commerce shell, and desktop no longer duplicates the safety affordance.
- Added a reusable route-preview package so planned and review-gated routes render a richer prototype with required states, review gates, route metadata, and backend hints.
- Sanitized copy so Tips/Tipping, clinical, verification, parent/guardian, and safety placeholders remain canon-aligned.
- Added dispatcher widget tests and route-map golden screenshots at 360x800, 768x1024, and 1280x900.
- Added a source-only parity check for shared REST `/api` and Socket.IO `/socket.io/` contracts across Nest bootstrap, TypeScript contracts, Dart contracts, mobile provider defaults, the Socket.IO client, and nginx.
- Improved Flutter CLI and mobile web preview diagnostics so timeouts and preview failures print command, working directory, timeout knobs, and captured output.
- Added handoff guidance for sending exact changed files and exact test failures to Claude.

## Files Claude Should Review

- `apps/mobile/lib/core/navigation/lifenest_route_dispatcher.dart`
- `apps/mobile/lib/core/navigation/lifenest_route_registry.dart`
- `apps/mobile/lib/main.dart`
- `apps/mobile/lib/navigation/app_shell.dart`
- `apps/mobile/lib/features/preview/ui/wave_preview_hub.dart`
- `apps/mobile/lib/features/route_previews/route_previews.dart`
- `apps/mobile/lib/features/route_previews/ui/lifenest_route_preview.dart`
- `apps/mobile/lib/features/feed/ui/fyp_reels_shell.dart`
- `apps/mobile/lib/features/consultations/consultation_screen.dart`
- `apps/mobile/lib/features/consultations/screens/consultation_room_screen.dart`
- `apps/mobile/lib/features/verification/screens/verification_screen.dart`
- `apps/mobile/test/lifenest_route_dispatcher_test.dart`
- `apps/mobile/test/lifenest_route_catalog_golden_test.dart`
- `docs/claude/screenshots/lifenest_route_map_360x800.png`
- `docs/claude/screenshots/lifenest_route_map_768x1024.png`
- `docs/claude/screenshots/lifenest_route_map_1280x900.png`
- `docs/claude/browser-screenshots/lifenest_browser_route_map_1280x720.png`
- `docs/claude/screenshots/lifenest_shell_360x800.png`
- `docs/claude/screenshots/lifenest_shell_768x1024.png`
- `docs/claude/screenshots/lifenest_shell_1280x900.png`
- `scripts/check-mobile-contract-parity.mjs`
- `scripts/run-mobile-ui-checks.mjs`
- `scripts/run-flutter-analyze-if-available.mjs`
- `scripts/check-mobile-web-preview.mjs`
- `scripts/start-mobile-web-preview.mjs`

## Suggested Claude Prompt

Review this LifeNest Flutter route-dispatcher implementation as a senior product engineer and design systems reviewer.

Focus on:

- Whether the 80-screen route prototype is honest about scaffolded vs planned vs review-gated surfaces.
- Whether the 22/40/18 effective route split is clear enough for QA and review.
- Whether route metadata, fallbacks, review gates, and canonical terms are clear enough for a demo and QA.
- Whether the navigation architecture creates maintainability risks.
- Whether the Screen Map UX is understandable on mobile/tablet/desktop.
- Whether any copy or state could imply unapproved clinical, crisis, minor, prescription, regulatory, or payment behavior.
- Whether widget tests and golden screenshots cover the most useful failures.

Return:

- Critical issues first, with file and line references if possible.
- Simplifications or architecture improvements.
- Missing tests.
- UX copy improvements.
- Anything Codex should implement next.

## How To Send Exact Files And Failures To Claude

When asking Claude to review a specific change, attach or paste only the exact files in scope plus the failing command output. Keep the packet small enough that Claude can reason line-by-line.

Use this shape:

```text
Task:
Review these LifeNest files for regressions against the canon rules and route/runtime contract.

Changed files:
- scripts/check-mobile-contract-parity.mjs
- scripts/run-mobile-ui-checks.mjs
- scripts/run-flutter-analyze-if-available.mjs
- scripts/check-mobile-web-preview.mjs
- scripts/start-mobile-web-preview.mjs
- docs/claude/CLAUDE_REVIEW_PACKET.md

Commands run:
- npm run check:mobile-contract-parity
- npm run check:claude-screenshots
- npm run check:mobile-web:strict

Failures:
Paste the exact terminal output from the first failing command here, including command, working directory, timeout, stdout/stderr tail, and exit code.

Review request:
Return critical issues first with file and line references. Do not suggest backend auth, wallet, Prisma, or queue implementation changes unless the failure is caused by these exact files.
```

For Flutter or preview failures, include the diagnostics printed by the scripts:

- `Command`
- `Working directory`
- `Timeout`
- captured stdout/stderr tail
- preview URL, retry count, and response snippet when available

## Verification Results

Latest successful checks:

```text
npm run check:mobile-ui
flutter pub get
flutter analyze
flutter test
All tests passed.
LifeNest mobile UI checks passed.

npm run check:claude-screenshots
Verified 6 Claude screenshot PNGs.

npm run check:mobile-contract-parity
LifeNest mobile/API contract parity check passed.
Verified 31 REST route constants plus /api and /socket.io source parity.
```

Additional checks:

```text
npm run check
Passed. Optional dependency/Docker/API checks skipped where local tooling is unavailable.

node scripts/check-canon.mjs
LifeNest local canon check passed.

node scripts/verify-baseline.mjs
LifeNest baseline verification passed.

npm run check:mobile-web:strict
LifeNest mobile preview is reachable at http://127.0.0.1:8094/.
```

To reproduce the exact web preview before running the web check:

```powershell
cd C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged\apps\mobile
flutter run -d web-server --web-hostname 127.0.0.1 --web-port 8094
```

## Test Failures Fixed During This Pass

1. Analyzer warnings in `lifenest_route_dispatcher.dart`
   - Unused imports for FYP, onboarding, and healthcare shells.
   - Fixed by removing unused imports and leaving review-gated clinical routes as placeholders.

2. Dispatcher test could not find `route-card-S045`
   - Cause: the route card was below the initially built `ListView` viewport.
   - Fixed by scrolling until the card is visible before tapping.

3. Dispatcher test used the wrong `scrollable` finder
   - Cause: the test passed a `ListView` finder where Flutter expected a `Scrollable`.
   - Fixed by allowing `scrollUntilVisible` to use the default `Scrollable`.

4. Stale Flutter web-server process initially rendered a blank canvas
   - Fixed by restarting `npm run start:mobile-web`.
   - Verified the in-app browser at `http://127.0.0.1:8094/#/routes` and saved a browser screenshot.
   - Deterministic Flutter golden screenshots remain the source of truth for fixed-size review.

## Screenshot Artifacts

Refresh the Claude handoff screenshots from the current Flutter goldens:

```powershell
node scripts/sync-claude-screenshots.mjs
```

To verify the Claude screenshot bundle without copying:

```powershell
npm run check:claude-screenshots
```

Route Map:

- `docs/claude/screenshots/lifenest_route_map_360x800.png`
- `docs/claude/screenshots/lifenest_route_map_768x1024.png`
- `docs/claude/screenshots/lifenest_route_map_1280x900.png`
- `docs/claude/browser-screenshots/lifenest_browser_route_map_1280x720.png`
- `apps/mobile/test/goldens/lifenest_route_map_360x800.png`
- `apps/mobile/test/goldens/lifenest_route_map_768x1024.png`
- `apps/mobile/test/goldens/lifenest_route_map_1280x900.png`

App Shell:

- `docs/claude/screenshots/lifenest_shell_360x800.png`
- `docs/claude/screenshots/lifenest_shell_768x1024.png`
- `docs/claude/screenshots/lifenest_shell_1280x900.png`
- `apps/mobile/test/goldens/lifenest_shell_360x800.png`
- `apps/mobile/test/goldens/lifenest_shell_768x1024.png`
- `apps/mobile/test/goldens/lifenest_shell_1280x900.png`

## Diff Summary

Because this workspace is currently untracked from the repository root, `git diff` cannot provide a normal tracked patch. Review these edited/added files as the effective diff for this pass:

- Added `apps/mobile/lib/core/navigation/lifenest_route_dispatcher.dart`
- Added `apps/mobile/test/lifenest_route_dispatcher_test.dart`
- Added `apps/mobile/test/lifenest_route_catalog_golden_test.dart`
- Added route-map golden PNGs under `apps/mobile/test/goldens/`
- Updated `apps/mobile/lib/main.dart`
- Updated `apps/mobile/lib/navigation/app_shell.dart`
- Updated `apps/mobile/lib/features/preview/ui/wave_preview_hub.dart`
- Updated copy in feed, notifications, onboarding, consultation, and verification placeholder surfaces.
- Added `apps/mobile/lib/features/route_previews/` for reusable planned/review-gated route prototypes.
- Regenerated app-shell golden PNGs under `apps/mobile/test/goldens/`
- Copied handoff screenshots into `docs/claude/screenshots/`
- Saved the live browser capture into `docs/claude/browser-screenshots/`
- Added `check:claude-screenshots` package script.
- Added `check:mobile-contract-parity` package script and wired it into `npm run check`.
- Improved Flutter and mobile web preview timeout/failure diagnostics in the local helper scripts.
- Kept `npm run check:mobile-ui` as the full Flutter acceptance gate; `npm run check` remains the lighter monorepo aggregate and `npm run check:strict` uses the stricter mobile gate.
- Added `apps/mobile/test/failures/` to `.gitignore` so stale local golden failure diffs are not accidentally handed off.

## Recommended Next Claude Review Questions

- Should the account/auth onboarding routes S001-S007 be the first planned route-preview cluster promoted to dedicated production shells?
- Should `/routes` become an admin/operator-only QA surface later, or remain a development-only debug route?
- Should review-gated screens expose a formal approval-state object so policy can unlock them without code changes?
- Should the route registry own sample demo IDs, or is the dispatcher-level replacement acceptable for now?
