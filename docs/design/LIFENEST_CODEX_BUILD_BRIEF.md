# LIFENEST Design System — Codex Build Brief

**Goal:** implement the 2026 brand refresh so the app looks like Opus 4.8 designed it.
**Read first (in order):** `LIFENEST_BRAND_GUIDE.md` → `LIFENEST_DESIGN_TOKENS.md` → `LIFENEST_COMPONENTS_AND_IA.md`.
**Authoritative numbers:** the runnable Dart in `packages/design-system/lib/`.

---

## 0. What is ALREADY done (don't rebuild — consume it)

- ✅ Brand assets: `docs/design/assets/*.svg` (icon, mono, mark, spark, wordmark, 6 district marks).
- ✅ `packages/design-system/lib/districts/district_registry.dart` — evolved bold palette + new `onPrimaryColorValue`, `secondaryAccentColorValue` fields.
- ✅ `packages/design-system/lib/tokens/lifenest_color_tokens.dart` (neutrals, Ember, semantic, money, dark reservations).
- ✅ `…/lifenest_typography_tokens.dart`, `…/lifenest_spacing_tokens.dart`, `…/lifenest_motion_tokens.dart`.

Your job is to **wire these into the app** and build the components/screens/transitions.

---

## 1. Universal guardrails (every task)

- **Tokens only.** No raw hex, font sizes, radii, or durations in widgets — reference the token classes. If you need a value that doesn't exist, add it to the token file, not inline.
- **Don't rename** existing public widgets/classes (`LifeNestButton`, `LifeNestSurfaceCard`, `LifeNestDistrictThemeData`, etc.) — evolve them in place so call sites keep compiling.
- **Reduce-motion is mandatory** on every animated widget (gate on `MediaQuery.disableAnimations`; mirror `LifeNestSkeletonBox`). The global `apps/mobile/test/flutter_test_config.dart` sets `disableAnimations: true` — never reintroduce a perpetual `..repeat()` that isn't gated, or tests hang.
- **No business logic / money rules in widgets.** UI calls existing backend endpoints; the server owns money/escrow.
- **Money is never lane-tinted** and always uses tabular figures.
- **Clinical copy stays non-diagnostic.** Don't soften MedSphere/Vively-health restraint.
- Stage explicit paths (no `git add .`); commit to the task's named branch.
- Accessibility: text AA, tap targets ≥ 48, no colour-only meaning.
- On ambiguity: pick the conventional option, proceed, record under `## NOTES`.

---

## 2. Phases, branches & file ownership (collision-free)

| # | Phase | Branch | Owns (may modify) | Depends on |
|---|---|---|---|---|
| 1 | Theme wiring + fonts | `codex/ds-foundation` | `apps/mobile/pubspec.yaml` (add `google_fonts`), `apps/mobile/lib/core/config/lifenest_district_theme.dart` (add `onPrimary`,`secondaryAccent`), build a `LifeNestTheme` MaterialTheme from tokens, `flutter_launcher_icons` config | — |
| 2 | The Spark widget | `codex/ds-spark` | NEW `packages/design-system/lib/components/lifenest_spark.dart` (+ export) | 1 |
| 3 | Evolve primitives | `codex/ds-primitives` | `apps/mobile/lib/core/widgets/lifenest_primitives.dart` only | 1, 2 |
| 4 | Shell + bottom nav + Home hub | `codex/ds-shell` | `apps/mobile/lib/core/navigation/**`, NEW `…/features/home/**` | 1–3 |
| 5 | District Flood transition | `codex/ds-flood` | NEW `apps/mobile/lib/core/navigation/district_flood_route.dart`; wire hub→lane | 4 |
| 6 | Retheme 6 district homes | `codex/ds-districts` | `apps/mobile/lib/features/{vively,thrivemen,nextgen,medsphere,herbalnest,fitcircle}/ui/**` | 1–5 |
| 7 | Wallet/NestReel/Consult polish | `codex/ds-screens` | those feature `ui/` dirs only | 1–6 |
| 8 | App icon + splash | `codex/ds-brand` | `flutter_launcher_icons`, native splash config, `assets/` registration in `pubspec.yaml` | 1 |

**Shared-file rule:** only `apps/mobile/pubspec.yaml` is touched by >1 task (1 and 8). Both **append** to the `assets:`/`dependencies:` blocks — never reorder. One-line 3-way merges.

**Merge order:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8.

---

## 3. Acceptance gates (per phase)

| # | Must pass before "done" |
|---|---|
| 1 | `flutter analyze --no-pub` clean on touched files; app boots; `LifeNestDistrictThemeData` exposes `onPrimary`+`secondaryAccent` and lerps them; Plus Jakarta Sans + Inter render. |
| 2 | `LifeNestSpark` renders all 4 states; reduce-motion → static, no controller running; new widget test passes (tall viewport + `disableAnimations`). |
| 3 | Buttons radius 16 + shelf-press; cards radius 22 + glow tint; loaders use `LifeNestSpark(thinking)`; existing primitive tests still green. |
| 4 | 5-tab nav, raised Ember center; Home hub shows Spark greeting + 6 district cards; active colour follows lane. |
| 5 | Hub→lane plays circular-reveal Flood + `AnimatedTheme` lerp; reduce-motion → fade; back reverses. |
| 6 | All six lane homes use only tokens + Spark + Flood entry; section template identical across lanes; each lane's widget tests pass. |
| 7 | Wallet uses `moneyXL` tabular, no lane tint, no motion; NestReel/consult success → Reward Pop; clinical copy unchanged. |
| 8 | `flutter_launcher_icons` generates from `assets/lifenest-icon.svg` render; splash plays Spark Drop; icons correct on Android+iOS. |

---

## 4. One-click prompts

> Each is self-contained. Replace nothing; obey §1 guardrails. Work only in your branch's owned paths.

### Prompt 1 — `codex/ds-foundation`
```
Branch codex/ds-foundation. Wire the LIFENEST token foundation into the app.
1) Add `google_fonts` to apps/mobile/pubspec.yaml. Build a LifeNestTheme that produces a
   Material ThemeData from packages/design-system/lib/tokens/* (paper scaffold, ink text,
   Plus Jakarta Sans display via GoogleFonts, Inter body, the radius/elevation tokens) and
   attaches LifeNestDistrictThemeData as a ThemeExtension. Default extension = Ember/hub.
2) Extend LifeNestDistrictThemeData (apps/mobile/lib/core/config/lifenest_district_theme.dart)
   with `onPrimary` and `secondaryAccent` Colors sourced from the new district fields; include
   them in fromDistrict/copyWith/lerp.
3) Configure flutter_launcher_icons to point at the 1024 icon render (placeholder path ok; the
   PNG is produced in Prompt 8 — leave the config ready).
Guardrails: tokens only; don't rename anything; flutter analyze clean on touched files.
Record decisions in ## NOTES. Acceptance gate #1.
```

### Prompt 2 — `codex/ds-spark`
```
Branch codex/ds-spark. Create packages/design-system/lib/components/lifenest_spark.dart per
LIFENEST_COMPONENTS_AND_IA.md §B: one StatefulWidget, enum {idle,thinking,celebrate,rest},
AnimationController + CustomPainter, geometry/stops ported from docs/design/assets/lifenest-spark.svg.
Colour = widget.color ?? context.lifeNestDistrictTheme.primary. celebrate fires
HapticFeedback.mediumImpact(). MANDATORY: if MediaQuery.disableAnimations, render the static glow
for all states and do not run the controller. Export it from the package. Add a widget test
(tall viewport, disableAnimations true) asserting each state builds and no timer remains pending.
Acceptance gate #2.
```

### Prompt 3 — `codex/ds-primitives`
```
Branch codex/ds-primitives. Evolve apps/mobile/lib/core/widgets/lifenest_primitives.dart to the
new tokens (see §C): LifeNestButton radius md(16), min height 52, button text style, shelf-press
(translateY+2/shadow drop on tapDown, 120ms), loading uses inline LifeNestSpark(thinking).
LifeNestSurfaceCard radius lg(22) + e1 shadow (tint:theme.glow on lane surfaces) + tap scale 0.98→e2.
Chips/badges to pill + lane soft/primary; VerifiedBadge keeps verified #1A5F7A. StatePanel empty
state uses LifeNestSpark(rest). Keep all class names/APIs. Keep reduce-motion behaviour.
Existing tests must stay green. Acceptance gate #3.
```

### Prompt 4 — `codex/ds-shell`
```
Branch codex/ds-shell. Build the global AppShell + LifeNestBottomNav (5 items: Home, Discover,
NestReel raised Ember center with e3, Wallet, You; active colour = active lane / Ember on hub) and
the Home hub feature (apps/mobile/lib/features/home/**) per §A.3: Spark greeting (idle), Continue
row, six district entry cards in lane gradients with their marks, "Today across LifeNest". District
cards expose their centre Offset + lane primary for the Flood (Prompt 5). Tokens only; tall-viewport
widget test. Acceptance gate #4.
```

### Prompt 5 — `codex/ds-flood`
```
Branch codex/ds-flood. Create district_flood_route.dart: a PageRouteBuilder that circular-reveals
the lane gradient from the tapped card centre (ClipPath growing-radius clipper, 520ms standard) while
wrapping in AnimatedTheme so LifeNestDistrictThemeData lerps old→new lane. Wire Home hub cards to it.
reduce-motion → plain fade. Back reverses. Acceptance gate #5.
```

### Prompt 6 — `codex/ds-districts`
```
Branch codex/ds-districts. Retheme the six existing lane home screens
(apps/mobile/lib/features/{vively,thrivemen,nextgen,medsphere,herbalnest,fitcircle}/ui/**) to the new
tokens + Spark + Flood entry, keeping the IDENTICAL section template (§A.5). Add a lane-coloured Spark
to each hero; Breathe motion on the focus card for wellness lanes only; MedSphere stays restrained,
copy non-diagnostic. Keep each lane's repository/demo-seed and tests; update tests for new structure
(tall viewport). Acceptance gate #6.
```

### Prompt 7 — `codex/ds-screens`
```
Branch codex/ds-screens. Polish Wallet (moneyXL tabular, restrained, NO lane tint, NO motion;
top-up success → Reward Pop), NestReel (full-bleed, floating controls, Spark thinking on load,
tip/boost success → Reward Pop), and MedSphere consult booking/room (calm, verified trust cues,
non-diagnostic). Work only in those feature ui/ dirs. Acceptance gate #7.
```

### Prompt 8 — `codex/ds-brand`
```
Branch codex/ds-brand. Produce a 1024 PNG render of docs/design/assets/lifenest-icon.svg, run
flutter_launcher_icons for Android+iOS, register brand SVGs under pubspec assets, and build the
splash (ink bg, mark, Spark Drop → Home). Verify icons on both platforms. Append-only edits to
pubspec.yaml assets/deps. Acceptance gate #8.
```

---

## 5. Definition of done (whole project)
All 8 gates pass · `flutter analyze --no-pub` clean · existing + new widget tests green · app boots to splash→hub→lane with the Flood · reduce-motion safe · icons/splash branded · no raw style values in widgets.
```
