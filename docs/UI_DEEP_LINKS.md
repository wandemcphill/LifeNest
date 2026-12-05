# LifeNest UI Deep Links

Date: 2026-12-05
Owner: UI Thread 2
Status: RUNTIME DISPATCHER ACTIVE — CARE UNLOCKED
Last verification command: `flutter test test/lifenest_route_registry_test.dart test/lifenest_route_dispatcher_test.dart`
Unresolved blockers: production Postgres/Redis/worker runtime and real payment provider secrets remain outside this UI unlock.
Available preview checks: `npm run check:mobile-web:strict`,
`node scripts/sync-claude-screenshots.mjs`, and
`npm run check:claude-screenshots`.

## Default Schemes

- Custom scheme: `lifenest://`
- Universal-link placeholder: `https://app.lifenest.health/`

## Source Of Truth

The source of truth for mobile UI route metadata is
`apps/mobile/lib/core/navigation/lifenest_route_registry.dart`.
Runtime dispatch is implemented in
`apps/mobile/lib/core/navigation/lifenest_route_dispatcher.dart`, with a
development Screen Map available at `/routes`.

Coverage and behavior:

- `S001` through `S085` are registered in `LifeNestUiRouteRegistry.routes`.
- Every registered route can now be opened through the dispatcher.
- Effective route coverage is 85 scaffolded routes, 0 planned route-preview
  routes, and 0 review-gated placeholders.
- Formerly gated care surfaces (NextGen, parent/guardian, herbal, clinical,
  crisis, prescription, video) now dispatch concrete unlocked screens.
- `LockedCareStatusScreen` is no longer the care dispatch path.
- `S012` is the deep-link fallback screen at `/deep-link/fallback`.
- Custom-scheme links use `lifenest://app/...`.
- Empty targets resolve to `S012` with `emptyLocation` fallback metadata.
- Unknown, missing, expired, or unauthorized targets resolve to `S012` with
  `unknownRoute` fallback metadata.
- Payment and creator-economy terminology is restricted to the canonical labels
  `Korapay`, `Paystack`, `Tips`, and `Tipping`.

## Effective Dispatcher Snapshot

| Effective route state | Count | Dispatch target |
| --- | ---: | --- |
| Scaffolded | 85 | Concrete unlocked care and member surfaces. |
| Planned route-preview | 0 | None remaining. |
| Review-gated placeholder | 0 | None remaining; former gates cleared. |

## Route Registry Snapshot

The table below lists stored registry metadata after the 2026-12-05 care unlock.
Review gates are empty across the registry.

| ID | Screen | Primary path | Status | Aliases | Review gates | Canonical terms |
| --- | --- | --- | --- | --- | --- | --- |
| `S001` | Splash / Launch | `/launch` | scaffolded | - | - | - |
| `S002` | Auth Welcome | `/auth/welcome` | scaffolded | - | - | - |
| `S003` | Sign In | `/auth/sign-in` | scaffolded | - | - | - |
| `S004` | Create Account | `/auth/create-account` | scaffolded | - | - | - |
| `S005` | Verify Contact | `/auth/verify-contact` | scaffolded | - | - | - |
| `S006` | Password Recovery | `/auth/password-recovery` | scaffolded | - | - | - |
| `S007` | Profile Setup | `/profile/setup` | scaffolded | - | - | - |
| `S008` | District Picker | `/districts/picker` | scaffolded | - | - | - |
| `S009` | App Shell / Home Tabs | `/home` | scaffolded | `/`, `/app` | - | - |
| `S010` | Global Search | `/search` | scaffolded | `/global-search` | - | - |
| `S011` | Notifications Inbox | `/notifications` | scaffolded | - | - | - |
| `` | Deep Link Fallback | `` | scaffolded | - | - | - |
| `S013` | Home Feed | `/feed/home` | scaffolded | - | - | - |
| `S014` | For You Feed | `/feed/for-you` | scaffolded | `/feed` | - | - |
| `S015` | Following Feed | `/feed/following` | scaffolded | - | - | - |
| `S016` | Discovery Highlights | `/discovery/highlights` | scaffolded | - | - | - |
| `S017` | LifeNest Wellness Home | `/districts/wellness` | scaffolded | - | - | - |
| `S018` | ThriveMen Home | `/districts/thrivemen` | scaffolded | - | - | - |
| `S019` | NextGen Home | `/districts/nextgen` | scaffolded | - | - | - |
| `S020` | MedSphere Home | `/districts/medsphere` | scaffolded | - | - | - |
| `S021` | HerbalNest Home | `/districts/herbalnest` | scaffolded | - | - | - |
| `S022` | FitCircle Home | `/districts/fitcircle` | scaffolded | - | - | - |
| `S023` | District Detail | `/districts/:districtId` | scaffolded | - | - | - |
| `S024` | Topic Detail | `/topics/:topicId` | scaffolded | - | - | - |
| `S025` | Creator Profile Preview | `/creators/:creatorId/preview` | scaffolded | - | - | Tips |
| `S026` | Content Detail | `/content/:contentId` | scaffolded | - | - | - |
| `S027` | Live Lobby | `/live` | scaffolded | `/rooms` | - | - |
| `S028` | Live Room Viewer | `/live/rooms/:roomId` | scaffolded | `/rooms/:roomId` | - | Tips, Tipping |
| `S029` | Live Room Host | `/live/rooms/:roomId/host` | scaffolded | - | - | - |
| `S030` | Request To Speak | `/live/rooms/:roomId/request-to-speak` | scaffolded | - | - | - |
| `S031` | Live Appreciation Sheet | `/live/rooms/:roomId/tips` | scaffolded | `/rooms/:roomId/tips` | - | Korapay, Paystack, Tips, Tipping |
| `S032` | Live Reconnect | `/live/reconnect` | scaffolded | - | - | - |
| `S033` | Support Group Directory | `/support/groups` | scaffolded | - | - | - |
| `S034` | Support Group Detail | `/support/groups/:groupId` | scaffolded | - | - | - |
| `S035` | Anonymous Support Thread | `/support/threads/:threadId/anonymous` | scaffolded | - | - | - |
| `S036` | Support Group Live Session | `/support/groups/:groupId/live` | scaffolded | - | - | - |
| `S037` | Support Moderator Queue | `/support/moderation` | scaffolded | - | - | - |
| `S038` | Replay Library | `/replays` | scaffolded | - | - | - |
| `S039` | Replay Detail | `/replays/:replayId` | scaffolded | - | - | Tips |
| `S040` | Replay Processing | `/replays/:replayId/processing` | scaffolded | - | - | - |
| `S041` | Replay Locked | `/replays/:replayId/locked` | scaffolded | - | - | - |
| `S042` | Creator Studio Home | `/creator/studio` | scaffolded | - | - | - |
| `S043` | Creator Content Manager | `/creator/content` | scaffolded | - | - | - |
| `S044` | Creator Scheduling | `/creator/scheduling` | scaffolded | - | - | - |
| `S045` | Wallet Overview | `/wallet` | scaffolded | `/wallet/overview` | - | - |
| `S046` | Add Money / Payment Method | `/wallet/add-money` | scaffolded | - | - | Korapay, Paystack |
| `S047` | Payment Provider Choice | `/wallet/payments/providers` | scaffolded | - | - | Korapay, Paystack |
| `S048` | Payment Status | `/wallet/payments/status/:paymentId` | scaffolded | `/payments/:paymentId/status` | - | Korapay, Paystack |
| `S049` | Transaction Detail | `/wallet/transactions/:transactionId` | scaffolded | - | - | Korapay, Paystack |
| `S050` | Appreciation History | `/wallet/tips` | scaffolded | - | - | Tips, Tipping |
| `S051` | Payouts Overview | `/wallet/payouts` | scaffolded | - | - | - |
| `S052` | Payout Request | `/wallet/payouts/request` | scaffolded | - | - | - |
| `S053` | Payout Review Status | `/wallet/payouts/:payoutId/review` | scaffolded | - | - | - |
| `S054` | Storefront Directory | `/storefronts` | scaffolded | - | - | - |
| `S055` | Storefront Catalog | `/storefronts/:storefrontId/catalog` | scaffolded | - | - | - |
| `S056` | Product Detail | `/storefronts/products/:productId` | scaffolded | - | - | - |
| `S057` | Cart | `/cart` | scaffolded | - | - | - |
| `S058` | Checkout | `/checkout` | scaffolded | - | - | Korapay, Paystack |
| `S059` | Order Status | `/orders/:orderId/status` | scaffolded | - | - | - |
| `S060` | Consultation Directory | `/consultations` | scaffolded | `/healthcare/professionals` | - | - |
| `S061` | Professional Profile | `/professionals/:professionalId` | scaffolded | - | - | - |
| `S062` | Book Consultation | `/consultations/book` | scaffolded | - | - | - |
| `S063` | Consultation Detail | `/consultations/:consultationId` | scaffolded | - | - | - |
| `S064` | Video Consultation Lobby | `/consultations/:consultationId/video-lobby` | scaffolded | - | - | - |
| `S065` | Video Consultation Session | `/consultations/:consultationId/video` | scaffolded | - | - | - |
| `S066` | Prescription Detail | `/consultations/prescriptions/:prescriptionId` | scaffolded | - | - | - |
| `S067` | Healthcare Facility Directory | `/healthcare/facilities` | scaffolded | `/medical/facilities` | - | - |
| `S068` | Healthcare Facility Profile | `/healthcare/facilities/:facilityId` | scaffolded | `/medical/facilities/:facilityId` | - | - |
| `S069` | Verification Submission | `/verification/submit` | scaffolded | - | - | - |
| `S070` | Verification Appeal | `/verification/appeals/:appealId` | scaffolded | - | - | - |
| `S071` | Crisis Support | `/support/crisis` | scaffolded | `/crisis` | - | - |
| `S072` | Report Content | `/reports/new` | scaffolded | - | - | - |
| `S073` | Moderation Case Detail | `/moderation/cases/:caseId` | scaffolded | - | - | - |
| `S074` | Admin Dashboard | `/admin` | scaffolded | - | - | - |
| `S075` | Analytics Overview | `/analytics` | scaffolded | - | - | - |
| `S076` | Creator Metrics | `/creators/:creatorId/metrics` | scaffolded | - | - | Tips |
| `S077` | Settings | `/settings` | scaffolded | - | - | - |
| `S078` | Privacy And Consent | `/settings/privacy-consent` | scaffolded | - | - | - |
| `S079` | Parent/Guardian Consent | `/settings/parent-guardian-consent` | scaffolded | - | - | - |
| `S080` | Direct Messages | `/messages` | scaffolded | - | - | - |
| `S081` | Protected Checkout | `/protected-checkout` | scaffolded | `/checkout/protected` | - | Korapay, Paystack |
| `S082` | Escrow Detail | `/protected-transactions/:transactionId` | scaffolded | - | - | - |
| `S083` | QR And PIN Release | `/protected-transactions/:transactionId/release` | scaffolded | - | - | - |
| `S084` | Protected Dispute | `/protected-transactions/:transactionId/dispute` | scaffolded | - | - | - |
| `S085` | Visit Safety | `/visit-safety` | scaffolded | - | - | - |

## Review Gates

All former review gates are cleared. The registry no longer keeps NextGen,
parent/guardian, crisis, clinical, prescription, or regulatory gates on any
route.

## Canonical Payment And Tipping Terms

The registry recognizes only these canonical labels for provider and
creator-economy UI copy:

- `Korapay`
- `Paystack`
- `Tips`
- `Tipping`

Routes with canonical term metadata are `S025`, `S028`, `S031`, `S039`, `S046`, `S047`, `S048`, `S049`, `S050`, `S058`, `S076`, `S081`.

## Unauthenticated Behavior

1. Parse target intent.
2. Store pending navigation intent locally.
3. Show sign-in state.
4. After successful auth, replay intent if permission allows.
5. If permission is denied, show the `S012` fallback route metadata.

## Notes

- Release gate write-up: `docs/UI_RELEASE_GATE_2026-12-05.md` and
  `docs/UI_RELEASE_GATE_2026-12-05-care-unlock.md`.
- Remaining honesty limits (no crisis destinations API, no Rx GET-by-id, no
  LiveKit SDK attach, no Rx sign endpoint) are documented in the release gate.

## Constraint

Deep links are navigation intents, not backend route contracts. Do not invent
API routes from this document.
