# LifeNest UI Reference Integration

Source reference: `C:\Users\ayomc\Downloads\lifenest-ui.html`

This file is an engineering integration note for the new HTML reference. Treat the HTML as a visual reference only. Claude owns visual design direction; Codex-owned work should expose reusable tokens, docs, and mobile hooks without importing one-off HTML structure or changing backend architecture.

## Token Names

- Global colors: `ivory`, `ivory2`, `ivory3`, `charcoal`, `charcoal2`, `charcoal3`, `muted`, `muted2`, `pageBackground`, `railBackground`.
- District palette shape: `primary`, `primaryDark`, `surface`, `surfaceAlt`, `accent`, `glow`, `gradientStops`.
- Elevation: `sm`, `md`, `lg`, `xl`, matching the HTML shadow scale.
- Radius: `sm` 6, `md` 10, `lg` 16, `xl` 20, `xxl` 28, `pill` 999.
- Motion: `fast` 140ms, `normal` 260ms, `slow` 420ms, `district` 600ms with `easeOut`, `easeInOut`, and `easeSpring` curves.
- Navigation: `railWidth` 64, `railExpandedWidth` 240, `topBarHeight` 56, `desktopBreakpoint` 720.

## District Colors

| District | Id | Subtitle | Primary | Dark | Surface | Surface 2 | Accent | Glow | Gradient Stops |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Vively | `vively` | Women's Wellness | `#C96A8E` | `#A84E73` | `#FFF0F5` | `#FFE4EE` | `#F5B8D0` | `rgba(201,106,142,0.15)` | `#F8B4C8`, `#E891B0`, `#C96A8E` |
| ThriveMen | `thrivemen` | Men's Wellness | `#1E6B9E` | `#145483` | `#EFF7FF` | `#DBEEFF` | `#7EC8F0` | `rgba(30,107,158,0.15)` | `#5BA8D9`, `#2D7DB8`, `#1E5A8A` |
| NextGen | `nextgen` | Teen Wellness | `#7B5EA7` | `#63498E` | `#F5F0FF` | `#EAE0FF` | `#B8A0E0` | `rgba(123,94,167,0.15)` | `#A990D8`, `#8C6EC4`, `#6B4FA5` |
| MedSphere | `medsphere` | Healthcare Professionals | `#1A5F7A` | `#124A62` | `#EBF8FF` | `#D0EFFC` | `#6FC3E0` | `rgba(26,95,122,0.15)` | `#4FA8CC`, `#2A87AB`, `#1A6580` |
| HerbalNest | `herbalnest` | Traditional Medicine | `#3D7A5C` | `#2E6349` | `#F0FFF7` | `#DAFAED` | `#88C9A8` | `rgba(61,122,92,0.15)` | `#68B890`, `#489A72`, `#2F7A55` |
| FitCircle | `fitcircle` | Fitness & Wellness | `#C4622D` | `#A34E21` | `#FFF5EF` | `#FFE6D5` | `#F0A87A` | `rgba(196,98,45,0.15)` | `#E8906A`, `#D06C40`, `#B85428` |

## Navigation Behavior

- The reference uses a dark left rail that is collapsed at 64px and expands to 240px.
- Active rail items use a district-colored left indicator, white foreground, and a subtle rail-active background.
- The district switcher opens an overlay aligned to the rail and updates current district tokens: `primary`, `surface`, `surfaceAlt`, `gradientStops`, `glow`, and `accent`.
- Screen navigation toggles the active screen and top-bar title with a short fade-in motion.
- Mobile should keep the existing compact bottom handrail while wide screens use the tokenized rail breakpoint.

## UI Screen Inventory

- `home`: district welcome banner, live-session cards, side panels, and district-aware greetings.
- `live`: immersive live stage, speaker avatar, waveform, chat, reactions, viewer count, and Tipping affordance.
- `support`: support-circle room list, confidential room metadata, anonymous-friendly tags, voice/text controls, and crisis-support affordances.
- `creator`: creator studio metrics, scheduling, go-live action, charts, subscriptions, and content management.
- `store`: health store categories, verified providers, pharmacy/product cards, ratings, and add-to-cart controls.

## Canon Notes

- Canon districts are Vively, ThriveMen, NextGen, MedSphere, HerbalNest, and FitCircle.
- NextGen maps to teen and adolescent wellness, not a generic family district.
- Payment provider code must stay limited to `korapay` and `paystack`.
- Public monetization copy must use Tips/Tipping language.
- Store entities do not become Tipping recipients.
