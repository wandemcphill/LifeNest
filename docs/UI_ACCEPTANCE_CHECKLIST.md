# LifeNest UI Acceptance Checklist

Date: 2026-05-26
Owner: UI QA
Status: ACTIVE
Last verification command: `npm run check:mobile-ui`, `npm run check`,
and `npm run check:mobile-web:strict`
Unresolved blockers: full router package selection and sensitive-flow approvals remain open.

## Wave 0

- [x] Canonical repo path confirmed.
- [x] Canonical mobile source tree confirmed.
- [x] Flutter/Dart availability checked.
- [x] Flutter manifest status checked.
- [x] Routing state documented.
- [x] State management state documented.
- [x] Design-system paths documented.
- [x] Analyzer result recorded.
- [x] Execution mode declared.

## Wave 1

- [x] UI config exists.
- [x] DistrictTheme or equivalent pattern exists.
- [x] Breakpoints are centralized.
- [x] Core component primitives are implemented or inventoried.
- [x] Loading, empty, error, and offline components exist or are specified.
- [x] Canon scan coverage is documented.
- [x] Ownership map is generated from actual repo paths.
- [x] Backend dependency doc is initialized.
- [x] Risk register is initialized.

## Product Canon

- [x] Vively is the women's wellness district.
- [x] Payment provider UI must show only Korapay and Paystack.
- [x] Public monetization copy must use Tips/Tipping.
- [x] Storefront UI exposes no store Tips/Tipping controls.
- [x] Support-group participant identities are hidden by default.

## Completion Checks

- [x] All six district homes exist or are documented as blocked.
- [x] Support anonymity states exist.
- [x] Creator room request states exist.
- [x] Replay states include failed and unavailable states.
- [x] Verification failure states exist.
- [x] NextGen, crisis, clinical, prescription, parent/guardian, and regulatory copy risks are documented.
- [x] Screenshots generated or blocked with exact reason.
- [x] Analyzer/tests run or blocked with exact reason.
- [x] 80-screen route metadata registry exists and is covered by focused tests.
- [x] 80-route dispatcher is active.
- [x] Effective route split is documented as 22 scaffolded routes, 40 planned route-preview routes, and 18 review-gated placeholders.
- [x] 80-route dispatcher opens concrete shells for scaffolded routes, reusable route previews for planned routes, and locked or neutral placeholders for review-gated routes.
- [x] Claude screenshot handoff can be verified with `npm run check:claude-screenshots`.
- [x] Claude screenshot handoff can be refreshed with `node scripts/sync-claude-screenshots.mjs`.
- [x] Web preview reachability can be strictly checked with `npm run check:mobile-web:strict`.

## Wave 2-6 Static UI

- [x] Home Feed implements district pills, featured banner, For You cards, live rooms, groups, topics, courses, creators, and state coverage.
- [x] FYP/Reels shell remains available from Feed.
- [x] Wave 3 district, rooms, support groups, courses, and shared states are implemented and tested.
- [x] Wave 4 creator, wallet, Tips/Tipping, payouts, subscriptions, storefront, product, cart, checkout, KYC, and payment states are implemented and tested.
- [x] Wave 5 healthcare search, practitioner, booking, consultation, labs, hospitals, pharmacies, regulatory states, and prescription placeholders are implemented as static/review-gated shells and tested.
- [x] Wave 6 moderation, crisis placeholder, notifications, profile, DMs, saved library, creator tools, appeals, parent placeholder, and admin/operator states are implemented as static shells or review-gated placeholders and tested.
- [x] Storefront tests assert no Tips/Tipping controls appear on store surfaces.
- [x] Profile destination exposes a lightweight Wave 4-6 index while standalone heavy shells stay verified by focused tests.
- [x] Flutter golden artifacts exist for the runnable shell at 360x800, 768x1024, and 1280x900.
- [x] NextGen, crisis, clinical, prescription, and parent flows are marked as review-gated placeholders in shell copy and route metadata, not release-ready flows.
- [x] Wave 2-6 inventory rows now distinguish implemented static shells from route-intent-only work.
