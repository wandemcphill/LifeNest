# LifeNest UI Component System

Date: 2026-05-25
Owner: UI Thread 1
Status: FOUNDATION SOURCE ADDED
Last verification command: `dart format apps/mobile/lib/core/config/lifenest_ui_config.dart apps/mobile/lib/core/config/lifenest_district_theme.dart apps/mobile/lib/core/layout/lifenest_breakpoints.dart apps/mobile/lib/core/state/lifenest_ui_state.dart && node scripts\check-canon.mjs`
Unresolved blockers: Feature screens are not yet wired to the new foundation files.

## Confirmed Component And Token Sources

- `apps/mobile/lib/design/design_tokens.dart`
- `apps/mobile/lib/core/theme.dart`
- `packages/design-system/lib/tokens/lifenest_colors.dart`
- `packages/design-system/lib/themes/lifenest_theme.dart`
- `packages/design-system/lib/districts/district_registry.dart`
- `packages/design-system/lib/components/lifenest_card.dart`
- `apps/mobile/lib/core/navigation/lifenest_navigation_shell.dart`
- `apps/mobile/lib/core/config/lifenest_ui_config.dart`
- `apps/mobile/lib/core/config/lifenest_district_theme.dart`
- `apps/mobile/lib/core/layout/lifenest_breakpoints.dart`
- `apps/mobile/lib/core/state/lifenest_ui_state.dart`

## Added Mobile UI Foundation

- `LifeNestUiConfig` centralizes canonical district tokens/names, Korapay/Paystack provider support, Tips/Tipping labels, the 0.60 creator and 0.40 platform tipping shares, and the default support participant privacy setting.
- `LifeNestDistrictThemeData` provides a Flutter `ThemeExtension`-compatible district theme object with a registry keyed by canonical district token and district id. It can resolve the active district theme from `BuildContext`, with a Vively fallback.
- `LifeNestBreakpoints` centralizes compact, medium, and expanded width logic for source-only layout decisions.
- `LifeNestAsyncUiState` and `LifeNestRequestUiState` provide reusable UI state models. Enums cover button, chip, card, banner, sheet, skeleton, empty, error, and request states.

## District Theme Target

Required source-only target:

- `DistrictThemeData` or equivalent theme object.
- Registry keyed by canonical district code.
- Context/provider accessor for active district.
- Feature screens consume district theme rather than hardcoding colors.
- Shared LifeNest tokens keep platform consistency.

Current state: `DistrictRegistry` exists with district IDs, labels, colors, gradients, subtitles, and summaries. `LifeNestDistrictThemeData` now wraps it as a Flutter `ThemeExtension`-compatible source layer; app theme registration and feature consumption remain follow-up work.

## Required Primitive Families

| Component family | Required states |
| --- | --- |
| Buttons | default, pressed, disabled, loading, destructive, quiet |
| Chips | selected, unselected, disabled, safety, verified |
| Cards | standard, actionable, locked, warning, empty |
| Banners | info, warning, safety, success, offline |
| Sheets/dialogs | confirm, progress, failed, retry |
| Skeletons | list, card, detail, media |
| Empty states | first use, no results, no access, offline |
| Error states | auth required, permission denied, payment failed, provider unavailable, rate limited, unknown |
| Request controls | requested, pending, approved, declined, expired, cancelled |

## Breakpoints

Centralized in `apps/mobile/lib/core/layout/lifenest_breakpoints.dart`:

- compact: less than 600px
- medium: 600px to 1023px
- expanded: 1024px and above

## Forbidden Usage

- No store Tips/Tipping controls.
- No non-canonical provider UI.
- No non-canonical monetization terms.
- No participant real names by default in support-group participant view.
- No hardcoded 60/40 split outside central UI config.
