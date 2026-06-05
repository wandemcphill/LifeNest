# UI Reference Integration

Primary source file: `C:\Users\ayomc\Downloads\lifenest-ui.html`

Secondary source file: `C:\Users\ayomc\Downloads\lifenest-uiux-system.html`

## Canon Mapping

The downloaded HTML systems are useful as visual guidance, but external references can contain non-canonical wording. When translating them into Flutter/Dart, backend-facing docs, or contracts:

- Map the former women's district name to `Vively`.
- Keep official payment providers as `Korapay` and `Paystack`.
- Use `Tips` and `Tipping` only.
- Keep support-group identity private by default.

## Usable Design Inputs

- Global neutrals: `#FAF7F2`, `#FEFCF9`, `#1A1714`, `#2D2926`, `#6B6560`, `#E8E3DC`.
- District palette model: primary, soft, deep, accent, gradient, ambient.
- Typography: display serif for emotional editorial headings, DM Sans for app surfaces, mono only for compact metrics/codes.
- Motion: fast 150ms, base 280ms, slow 500ms, ambient 800ms.
- Radius scale: 8, 16, 24, 32, pill.

## Screen Map For Flutter Translation

- District emotional systems and onboarding arcs.
- Livestream room with immersive full-screen controls.
- Support group room with thread-first chat, anonymous aliases, review-gated safety affordance, and stage/audio request surfaces.
- Creator studio dashboard with rooms, replays, subscriptions, and analytics.
- Storefront and product cards with verification badges and separate store/product ratings.
- Replay and learning library with course/subscription affordances.
- Adaptive navigation: handrail/rail for wide screens, full-screen drawer or bottom handrail for compact screens.

## Engineering Rules

- Treat the HTML as a design reference, not a source of truth for product names or providers.
- Convert tokens into Flutter/Dart constants and `ThemeExtension`-style district metadata.
- Keep icons and labels ergonomic, but avoid visible instructional copy inside app screens.
- Do not import decorative one-off HTML structure directly into Flutter; build reusable app components.
- Preserve separate district identities while sharing core component behavior.

## Follow-Up Tasks

- Add compact/mobile token parity for spacing, radius, motion, and dark surfaces.
- Build a screen inventory linking each HTML section to a Flutter route/component.
- Keep screenshot-based review current with `npm run check:mobile-ui:update-goldens`
  and `node scripts/sync-claude-screenshots.mjs`.
- Compare `lifenest-ui.html` against the existing design-system package before replacing any tokens.
