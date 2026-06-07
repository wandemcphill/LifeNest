# LIFENEST — Brand & Identity Guide

**Version:** 1.0 (2026 refresh) · **Status:** Authoritative · **Owner:** Design
**Companion specs:** `LIFENEST_DESIGN_TOKENS.md` · `LIFENEST_COMPONENTS_AND_IA.md` · `LIFENEST_CODEX_BUILD_BRIEF.md`
**Assets:** `docs/design/assets/`

---

## 0. The one-paragraph thesis

LIFENEST is a calm, editorial, warm-paper app that **floods with a confident colour when you enter one of six wellness lanes**, warmed by rounded forms and breathing motion, with one delight moment per lane. We borrow **clarity** from Airbnb, **restraint on money/data** from Robinhood, **empathy** from Headspace, **editorial premium** from Sephora, and **stickiness** from Duolingo — and unify them under one ownable atom: **the Spark, cradled in the Nest.**

---

## 1. Brand story — why "Nest"

The name is *Life-Nest*, and the product already speaks it: **NestReel, NestPulse, HerbalNest.** A nest means belonging, safety, warmth, growth, and gathering — Airbnb's "belonging" thesis, but more intimate and more human. It is the perfect container metaphor for a super-app that must hold six different worlds without feeling fragmented.

- **The Nest** = the platform. Six woven strands (the districts) braided into one home.
- **The Spark** = the life inside it — the user, their progress, the moment of care. It is the only element that changes colour. Each lane gives the Spark its own light.

> One nest. Six lights. That is the whole identity.

---

## 2. The logo

### 2.1 The mark — "Nest + Spark"
Three nested arcs (a woven cradle) holding one glowing Spark.
- Nest arcs use the **warm ink ramp** (`ink900 → ink700 → ink500`), brightest twig outermost.
- The **Spark** is the colour-variable atom: **Ember Gold** by default; the district colour inside a lane.

**Files:** `assets/lifenest-mark.svg` (full) · `assets/lifenest-icon-mono.svg` (single-colour, uses `currentColor`).

### 2.2 The app icon
Premium warm-ink squircle, cream nest, Ember-Gold Spark with a soft hearth glow.
**File:** `assets/lifenest-icon.svg` (1024 master). Generate platform sizes from a 1024 PNG render via `flutter_launcher_icons`. Keep the mark inside the central 720 safe area; let the OS apply the final platform mask.

### 2.3 The wordmark
"LIFENEST" set in **Plus Jakarta Sans 800**, letter-spacing −2, in `ink900`. Horizontal lockup = compact mark + wordmark (`assets/lifenest-wordmark.svg`).
**In-app, prefer a `LifeNestWordmark` widget** (a styled `Text`, not the SVG) so it stays crisp and re-themes with the Spark.

### 2.4 District lockups
Identical mark, Spark recoloured per lane — `assets/districts/{vively,thrivemen,nextgen,medsphere,herbalnest,fitcircle}.svg`. **Never** redraw the nest per district; only the Spark's light changes.

### 2.5 Clear space & minimums
- Clear space = the Spark's diameter on all sides.
- Minimums: mark ≥ 24 px; app icon never below platform minimum; wordmark ≥ 96 px wide.

### 2.6 Logo don'ts
Don't rotate · don't recolour the nest arcs · don't add a second Spark · don't place the colour mark on a busy photo without the ink scrim · don't stretch · don't outline the wordmark.

---

## 3. The Spark system (our "mascot", without a mascot)

We deliberately **do not** ship a cartoon character — it would undercut clinical trust in MedSphere and consultations. Instead, **the Spark from the logo IS the personality**, reused as one cohesive, themeable element across four jobs:

| Role | Where | Behaviour |
|---|---|---|
| **Identity** | Logo, icon, splash | At rest in the nest. |
| **Loader** | Any async fetch | "Thinking" — gentle orbit / pulse (replaces spinners). |
| **Celebration** | Streaks, goals, payment success | "Reward Pop" — spring burst + haptic (the Duolingo moment). |
| **Companion** | Empty states, onboarding | "Rest"/"Listening" — dim, breathing; leads the eye. |

One widget, four states (`idle · thinking · celebrate · rest`), recoloured by the active lane. Trivial to build (an `AnimationController` + `CustomPainter`), totally on-brand, safe everywhere. Full spec in `LIFENEST_COMPONENTS_AND_IA.md §Spark`.

**Reduce-motion:** every looping Spark state must fall back to a static glow when `MediaQuery.disableAnimations` is true.

---

## 4. Colour — two tiers

### 4.1 Tier 1 — the house (lane-agnostic)
Warm **ink** + warm **paper**, never cold grey. One master accent: **Ember Gold `#F5A524`** — the lit nest at dusk — used on the Home hub, splash, master CTAs, and the default Spark.

`paper #FBF8F3` · `surface #FFFFFF` · `ink900 #1C1A17` (text) · `ink500 #6E665C` (secondary) · `ink100 #E8E2D8` (lines) · `ember #F5A524`.

### 4.2 Tier 2 — the six lanes
Pulled up to reference-grade confidence. **The signature mechanic: the app is neutral until you enter a lane, then the lane colour floods in** (see §6).

| Lane | Primary | Reference vibe |
|---|---|---|
| **Vively** — women's | `#F65C7E` coral-pink | Airbnb Rausch |
| **ThriveMen** — men's | `#2D5BFF` cobalt (mint `#36E0B0` pop) | Robinhood confidence |
| **NextGen** — teens | `#8B5CF6` electric violet | Duolingo energy |
| **MedSphere** — clinical | `#1E8FA8` cyan-teal *(−15% restraint)* | Robinhood clarity |
| **HerbalNest** — traditional | `#2E9E5B` forest green | Sephora-editorial earth |
| **FitCircle** — fitness | `#FF5A2C` tangerine | Headspace warmth/energy |

A full, well-spaced wheel — no two lanes collide. **MedSphere (and clinical Vively flows) stay calmer/cooler** so health reads as trustworthy, not toy-like. Exact ramps in `LIFENEST_DESIGN_TOKENS.md`.

### 4.3 Money colour is sacred
On financial figures only: `gain #16A34A`, `loss #DC2626`, otherwise `ink900`, always **tabular figures**. Never tint money with a lane colour.

---

## 5. Typography

Two free families (both on Google Fonts):
- **Display & headings → Plus Jakarta Sans** (700/800): rounded-geometric warmth.
- **Body, UI & numerics → Inter** (400/500/600): neutral clarity; **tabular** for money.

Scale (see tokens for full spec): Display XL 40 · Display L 32 · H1 28 · H2 22 · H3 18 · Body L 16 · Body M 14 · Label 13 · Caption 12 · Micro 11. Button labels use Plus Jakarta 700 (chunky, confident).

---

## 6. Motion — "just enough"

Functional + one delight. Four named signature moves (durations/curves in `lifenest_motion_tokens.dart`):

1. **District Flood** (520 ms) — tapped hub card's colour circular-reveals across the screen as the lane opens; chrome lerps via `AnimatedTheme`.
2. **Spark Drop** (360 ms) — the Spark falls into the nest on splash/first paint.
3. **Reward Pop** (240 ms, spring + haptic) — streaks, goals, payment success.
4. **Breathe** (4 s loop) — idle scale 1.0→1.02 on a focus card; wellness contexts only.

**Rules:** zero decorative motion on money/data screens; all looping motion gated on reduce-motion; max one delight per screen.

---

## 7. Navigation principle

**Bottom nav stays global** (5 items, thumb-zone): **Home · Discover · NestReel (raised center) · Wallet · You**. The six districts are **lanes entered from the Home hub**, not nav tabs. Entering a lane re-themes the whole chrome to that lane (the Flood). Full IA in `LIFENEST_COMPONENTS_AND_IA.md`.

---

## 8. Voice & tone

Warm, plain, respectful of time. Short sentences. Encouraging without being saccharine. Clinical contexts get precise, calm, non-diagnostic language (we never imply medical certainty). Celebrate effort, not vanity metrics.

---

## 9. Accessibility (non-negotiable)

- Text contrast ≥ AA (4.5:1 body, 3:1 large). All six `onPrimary` values are validated against their `primary`.
- Tap targets ≥ 48 px.
- Honour `disableAnimations` everywhere.
- Never encode meaning in colour alone (pair lane colour with icon/label).
- Full reduce-motion + dark-mode token reservations already in the token files.

---

## 10. Asset & token index

```
docs/design/assets/
  lifenest-icon.svg          # 1024 app icon (colour)
  lifenest-icon-mono.svg     # monochrome, currentColor
  lifenest-mark.svg          # nest + spark, no bg
  lifenest-spark.svg         # the atom (themeable)
  lifenest-wordmark.svg      # horizontal lockup
  districts/*.svg            # 6 lane marks (spark recoloured)
packages/design-system/lib/
  districts/district_registry.dart      # 6 lanes — evolved bold palette
  tokens/lifenest_color_tokens.dart     # neutrals + Ember + semantic + money
  tokens/lifenest_typography_tokens.dart
  tokens/lifenest_spacing_tokens.dart   # space · radius · elevation
  tokens/lifenest_motion_tokens.dart
```
