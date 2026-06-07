# LIFENEST — Design Tokens (single source of truth)

Mirrors the runnable Dart in `packages/design-system/lib/tokens/` and
`districts/district_registry.dart`. If a number disagrees, **the Dart wins** — update this doc.

---

## 1. Neutrals — warm ink ramp

| Token | Hex | Use |
|---|---|---|
| `ink900` | `#1C1A17` | Primary text, master mark |
| `ink800` | `#2A2620` | — |
| `ink700` | `#403B34` | Strong headings on tinted bg |
| `ink600` | `#574F46` | — |
| `ink500` | `#6E665C` | Secondary text |
| `ink400` | `#8C8378` | Micro / least-emphasis |
| `ink300` | `#A8A095` | Tertiary text, placeholders |
| `ink200` | `#CDC5B9` | Disabled fills |
| `ink100` | `#E8E2D8` | Hairlines / borders |
| `ink50`  | `#F4EEE5` | Sunken surface |

## 2. Surfaces

| Token | Hex | Use |
|---|---|---|
| `paper` | `#FBF8F3` | App background (warm) |
| `surface` | `#FFFFFF` | Raised cards |
| `surfaceSunken` | `#F4EEE5` | Wells, input fields |
| `overlayScrim` | `#1C1A17` @ 60% | Modals, photo scrims |

## 3. Ember Gold — master house accent

| Token | Hex | Use |
|---|---|---|
| `ember` | `#F5A524` | Hub accent, master CTA, default Spark |
| `emberDark` | `#D98A12` | Ember text on light (AA) |
| `emberDeep` | `#B86F08` | Pressed |
| `emberSoft` | `#FFF4DD` | Tint surface |
| `emberGlow` | `#F5A524` @ 15% | Halo / shadow tint |
| `onEmber` | `#1C1A17` | Ink on gold (gold is light → ink, not white) |
| `hubGradient` | `#FFC24B → #F5A524 → #E07B12` | Home hub hero |

## 4. Semantic

| Token | Hex | Soft |
|---|---|---|
| `success` | `#2E9E5B` | `#ECFAF0` |
| `warning` | `#F5A524` | `#FFF4DD` |
| `danger` | `#E5484D` | `#FDEDEE` |
| `info` | `#1E8FA8` | `#ECF9FB` |

## 5. Money (Robinhood discipline — figures only, tabular)

| Token | Hex |
|---|---|
| `gain` | `#16A34A` |
| `loss` | `#DC2626` |
| `moneyNeutral` | `#1C1A17` |

## 6. Districts — full token sets

> All six `onPrimary = #FFFFFF` (validated ≥ AA on their primary).
> `glow` = primary @ 15% alpha (`0x26`). Gradient = `[light, mid, deep]`.

### Vively — women's wellness (Airbnb Rausch)
| | hex |
|---|---|
| primary | `#F65C7E` |
| primaryDark | `#D63E63` |
| soft | `#FFF0F3` |
| surfaceAlt | `#FFE0E8` |
| accent | `#FFA8BE` |
| secondaryAccent | `#FFC24B` (warm gold) |
| gradient | `#FF8FA8 · #FB6486 · #E0436A` |

### ThriveMen — men's wellness (Robinhood cobalt)
| | hex |
|---|---|
| primary | `#2D5BFF` |
| primaryDark | `#1E3FCC` |
| soft | `#EEF2FF` |
| surfaceAlt | `#DCE4FF` |
| accent | `#8AA5FF` |
| secondaryAccent | `#36E0B0` (electric mint) |
| gradient | `#5B7BFF · #2D5BFF · #1B3FD6` |

### NextGen — teen wellness (Duolingo violet)
| | hex |
|---|---|
| primary | `#8B5CF6` |
| primaryDark | `#7037E0` |
| soft | `#F5F0FF` |
| surfaceAlt | `#E9DEFF` |
| accent | `#C4A8FF` |
| secondaryAccent | `#FF7AC6` (hot pink) |
| gradient | `#A78BFA · #8B5CF6 · #7338E8` |

### MedSphere — clinical (cyan-teal, −15% restraint)
| | hex |
|---|---|
| primary | `#1E8FA8` |
| primaryDark | `#15707F` |
| soft | `#ECF9FB` |
| surfaceAlt | `#D2EFF4` |
| accent | `#7FCEDD` |
| secondaryAccent | `#5BD6A6` (calm mint) |
| gradient | `#4FB3C7 · #2693AB · #16768A` |

### HerbalNest — traditional medicine (forest)
| | hex |
|---|---|
| primary | `#2E9E5B` |
| primaryDark | `#1F7D44` |
| soft | `#ECFAF0` |
| surfaceAlt | `#D2F2DC` |
| accent | `#86D6A2` |
| secondaryAccent | `#E0B23C` (honey/turmeric) |
| gradient | `#5CC47E · #36A862 · #1F8347` |

### FitCircle — fitness (tangerine)
| | hex |
|---|---|
| primary | `#FF5A2C` |
| primaryDark | `#E03E15` |
| soft | `#FFF1EC` |
| surfaceAlt | `#FFDDD0` |
| accent | `#FFA585` |
| secondaryAccent | `#FFD23C` (energy yellow) |
| gradient | `#FF8A5C · #FF5A2C · #E63E12` |

## 7. Typography scale

Family: display = **Plus Jakarta Sans**, text = **Inter** (wire via `google_fonts`).

| Style | Size/Line | Weight | Tracking | Family |
|---|---|---|---|---|
| displayXL | 40 / 44 | 800 | −0.8 | Jakarta |
| displayL | 32 / 37 | 800 | −0.6 | Jakarta |
| h1 | 28 / 34 | 700 | −0.4 | Jakarta |
| h2 | 22 / 28 | 700 | −0.2 | Jakarta |
| h3 | 18 / 23 | 700 | 0 | Jakarta |
| bodyL | 16 / 24 | 400 | 0 | Inter |
| bodyM | 14 / 20 | 400 | 0 | Inter |
| label | 13 / 16 | 600 | +0.1 | Inter |
| caption | 12 / 16 | 500 | 0 | Inter |
| micro | 11 / 14 | 600 | +0.4 | Inter |
| button | 16 | 700 | +0.1 | Jakarta |
| moneyXL | 36 / 38 | 700 | −1.0 | Inter tnum |
| moneyM | 18 / 21 | 600 | 0 | Inter tnum |

## 8. Spacing (base 4)

`x0 0 · xxs 2 · xs 4 · sm 8 · md 12 · lg 16 · xl 20 · xxl 24 · x3 32 · x4 40 · x5 48 · x6 64`
`screenGutter 20 · tapTarget 48 · bottomNavHeight 64`

## 9. Radius (softer than old 8px system)

`sm 10 (chips) · md 16 (buttons/inputs) · lg 22 (cards) · xl 28 (sheets/hero) · pill 999`

## 10. Elevation (warm, low-spread; tint with lane `glow` on lane surfaces)

| Token | Blur / Y / spread | Default colour |
|---|---|---|
| `e1` resting card | 16 / 6 / −4 | ink @ 6% |
| `e2` raised | 28 / 12 / −6 | ink @ 8% |
| `e3` floating (sheet, center action, toast) | 40 / 20 / −8 | ink @ 12% |

## 11. Motion

| Token | Value |
|---|---|
| instant / fast / base / slow / deliberate | 100 / 180 / 240 / 360 / 520 ms |
| breathe | 4000 ms loop |
| standard curve | `cubic(0.2, 0, 0, 1)` |
| entrance | `cubic(0.05, 0.7, 0.1, 1)` |
| exit | `cubic(0.3, 0, 0.8, 0.15)` |
| spring (reward) | `cubic(0.34, 1.56, 0.64, 1)` |

Signature moves: **District Flood** (deliberate/standard) · **Spark Drop** (slow/entrance) · **Reward Pop** (base/spring + haptic) · **Breathe** (breathe/easeInOut). All looping motion gated on `MediaQuery.disableAnimations`.
