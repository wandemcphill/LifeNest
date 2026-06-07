# LIFENEST — Components & Information Architecture

Buildable specs. Pairs with `LIFENEST_DESIGN_TOKENS.md` (numbers) and the runnable
token files. Everything here re-themes automatically through
`LifeNestDistrictThemeData.of(context)` (already a lerp-able `ThemeExtension`).

---

## A. Information architecture

### A.1 The shell
```
LifeNestApp
└─ AppShell (global, persistent)
   ├─ Body (IndexedStack over 5 tabs)
   └─ LifeNestBottomNav (5 items, thumb-zone, 64dp + safe area)
```

### A.2 Global bottom nav (5, never 6)
| Slot | Tab | Icon (rounded) | Notes |
|---|---|---|---|
| 1 | **Home** | nest/house | The hub — district entry |
| 2 | **Discover** | search/compass | Search + marketplace |
| 3 | **NestReel** | play, **raised center**, Ember-Gold | Feed + create (TikTok pattern); `e3` shadow |
| 4 | **Wallet** | wallet | Money — Robinhood restraint |
| 5 | **You** | avatar/person | Profile, settings, trust |

Active tab uses **the active lane colour** (Ember Gold on the hub). The center NestReel action is a raised pill that stays Ember Gold regardless of lane (it's a platform-wide surface).

### A.3 The Home hub = "the nest"
1. **Spark greeting** — Spark (idle) + a warm, time-aware line ("Evening, Ada").
2. **Continue** — resume cards (last consult, active challenge, draft reel).
3. **Your districts** — six large entry cards (Airbnb category style), each in its lane gradient with the lane mark. Tapping triggers the **District Flood**.
4. **Today across LifeNest** — light cross-lane highlights.

### A.4 District lanes (entered from hub, not nav)
Each lane re-themes the whole chrome. A persistent **"⌂ Nest"** chip (top-left) returns to the hub. Lanes follow ONE shared template (A.5).

### A.5 District home template (already proven in the built lane screens)
Order, top→bottom:
1. **Lane hero** — gradient header, lane name, the Spark in lane colour, a `_DataBanner` (live / cached / offline).
2. **Today's focus** — one primary card (`_FocusCard`) with Breathe motion (wellness lanes only).
3. **Collections** — horizontal cards.
4. **Live / Circles** — live classes (FitCircle), circles/groups (Vively), consults (MedSphere), etc.
5. **Verified guides** — people, with `LifeNestVerifiedBadge`.
6. **Safety note** — `LifeNestStatePanel`-style, lane-appropriate, non-diagnostic.

> Keep the section set identical across lanes; only content + colour change. This is what makes six lanes feel like one app.

---

## B. The Spark widget (the system's heartbeat)

`LifeNestSpark` — one widget, four states, themeable. Replaces all spinners and most empty-state art.

```dart
enum LifeNestSparkState { idle, thinking, celebrate, rest }

class LifeNestSpark extends StatefulWidget {
  final LifeNestSparkState state;
  final double size;        // default 48
  final Color? color;       // default: active lane primary, else Ember Gold
  const LifeNestSpark({super.key, this.state = LifeNestSparkState.idle, this.size = 48, this.color});
}
```

**Implementation contract**
- One `AnimationController` + a `CustomPainter` drawing: ambient glow (radial), core orb (radial light→primary→dark), specular highlight, optional sparkle rays (see `assets/lifenest-spark.svg` for exact geometry/stops — port those numbers).
- Colour resolves to `widget.color ?? context.lifeNestDistrictTheme.primary` (Ember Gold on hub).
- **State behaviours** (curves/durations from `lifenest_motion_tokens.dart`):
  - `idle` — slow breathe (scale 1.0↔1.04, `breathe`/easeInOut).
  - `thinking` — three sparkle rays orbit at `slow`; core pulses opacity. *Loader replacement.*
  - `celebrate` — one-shot `spring` burst (scale 1.0→1.25→1.0) + ray flash + `HapticFeedback.mediumImpact()`. *Reward Pop.*
  - `rest` — static dim glow at 60% (empty states).
- **Reduce-motion:** if `MediaQuery.disableAnimations`, render the static glow for ALL states (no controller running). Mirror the existing `LifeNestSkeletonBox` reduce-motion pattern.

**Where it appears:** splash (Spark Drop), every async load (`thinking`), payment/streak/goal success (`celebrate`), empty states & onboarding (`rest`/`idle`).

---

## C. Core components (evolve the existing primitives)

These already exist in `apps/mobile/lib/core/widgets/lifenest_primitives.dart` — **evolve in place** to the new tokens. Do not rename (keeps call sites stable).

### C.1 `LifeNestButton`
- Radius **md (16)** (was 8). Min height 52 (chunky/Duolingo). Label = `LifeNestType.button`.
- Tones: `primary` (lane primary, `onPrimary` text, `e1` glow-tinted), `quiet` (surface + lane-tinted border), `danger`.
- **Press = "shelf" depress:** translateY +2 and drop the shadow on `onTapDown` (the Duolingo tactile press). 120 ms.
- Loading state shows a tiny inline `LifeNestSpark(thinking)` instead of a `CircularProgressIndicator`.

### C.2 `LifeNestSurfaceCard`
- Radius **lg (22)** (was 8). `surface` bg, `ink100` hairline, `e1` shadow. On lane surfaces pass `tint: theme.glow`.
- Tap → scale 0.98 + shadow lift to `e2`, `fast`/standard.

### C.3 `LifeNestDistrictChip` / `LifeNestStatusBadge` / `LifeNestVerifiedBadge`
- Pill radius. Selected chip = lane `primary` + `onPrimary`; rest = lane `soft` + `primaryDark` text.
- Verified badge keeps the stable `verified #1A5F7A` (trust must not shift per lane).

### C.4 `LifeNestStatCard` / money readouts
- Numerics use `moneyXL`/`moneyM` (tabular). Gains `gain`, losses `loss`, else `ink900`. **No lane tint on money.** No motion.

### C.5 `LifeNestStatePanel` (empty/error/offline/locked)
- Compose with `LifeNestSpark(rest)` as the visual instead of a flat icon for empty/onboarding; keep the icon for error/offline (clarity).

### C.6 `_DataBanner` (live / cached / offline)
- Already in the lane screens. Standardize: live = `success` dot; cached = `warning` dot + "Showing saved"; offline = `LifeNestOfflineBanner`. Tabular timestamps.

---

## D. Signature transitions (build to these)

### D.1 District Flood ⭐
Entering a lane from a hub card:
1. Capture the tapped card's centre (global Offset) + lane `primary`.
2. Push the lane route with a custom `PageRouteBuilder`; in the transition, paint a **circular reveal** (`ClipPath` with a growing-radius `CircleClipper`) of the lane gradient from that centre, `deliberate` (520 ms) / `standard`.
3. Simultaneously wrap the app in `AnimatedTheme` so the `LifeNestDistrictThemeData` **lerps** old→new lane (chrome, accents, bottom-nav active colour follow for free — `lerp` already implemented).
Reverse on back. Respect reduce-motion → plain fade.

### D.2 Spark Drop
Splash / first hub paint: Spark translates from above into the nest with `slow`/`entrance`, then settles into `idle`.

### D.3 Reward Pop
See Spark `celebrate`. Trigger on: streak increment, goal/challenge complete, successful wallet top-up / tip / consult payment. One per event, never stacked.

### D.4 Breathe
`idle` Spark + the lane "Today's focus" card only. Wellness lanes. Off on money/clinical-data views.

---

## E. Screen blueprints (priority order for build)

1. **Splash** — ink bg, mark, Spark Drop → route to Home.
2. **Home hub** — A.3.
3. **District home ×6** — A.5 (already built; retheme to new tokens + add Spark + Flood entry).
4. **NestReel** — full-bleed feed; controls float; Spark `thinking` on load; tip/boost success → Reward Pop.
5. **Wallet** — Robinhood: big tabular balance (`moneyXL`), restrained, top-up success → Reward Pop.
6. **Consultation booking / room (MedSphere)** — calm, restrained, `verified` trust cues, non-diagnostic copy.
7. **Profile / You** — trust state, verification, settings (incl. a reduce-motion + dark-mode toggle hook).

---

## F. Definition of done (per screen)

- Uses only tokens (no raw hex/sizes in widgets).
- Re-themes correctly when the lane changes (test by switching token).
- Reduce-motion verified (no hang; Spark/skeletons static).
- Contrast AA on text; tap targets ≥ 48.
- Money never lane-tinted; clinical copy non-diagnostic.
- Widget test pumps with a tall viewport (`tester.view.physicalSize = Size(1200, 4000)`) so below-fold list items build, and sets `disableAnimations: true` (the global `flutter_test_config.dart` already does this).
