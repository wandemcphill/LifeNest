# LifeNest UI Deep Links

Date: 2026-05-26
Owner: UI Thread 2
Status: RUNTIME DISPATCHER ACTIVE
Last verification command: `npm run check:mobile-ui`
Unresolved blockers: backend wiring, approval-state unlocking, and production
analytics for route usage are not connected.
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

- `S001` through `S080` are registered in `LifeNestUiRouteRegistry.routes`.
- Every registered route can now be opened through the dispatcher.
- Effective route coverage is 22 scaffolded routes, 40 planned route-preview
  routes, and 18 review-gated placeholders.
- Scaffolded routes open their nearest static preview surface. Planned routes
  open the reusable route-preview prototype. Review-gated routes open locked or
  neutral placeholders until approval is complete.
- `S012` is the deep-link fallback screen at `/deep-link/fallback`.
- Custom-scheme links use `lifenest://app/...`.
- Empty targets resolve to `S012` with `emptyLocation` fallback metadata.
- Unknown, missing, expired, or unauthorized targets resolve to `S012` with
  `unknownRoute` fallback metadata.
- Review-gated routes expose placeholder metadata; their effective status is
  `reviewGatedPlaceholder` even when the stored route status is `scaffolded` or
  `sourceOnlyPlanned`.
- Payment and creator-economy terminology is restricted to the canonical labels
  `Korapay`, `Paystack`, `Tips`, and `Tipping`.

## Effective Dispatcher Snapshot

| Effective route state | Count | Dispatch target |
| --- | ---: | --- |
| Scaffolded | 22 | Concrete static shells. |
| Planned route-preview | 40 | Reusable route-preview prototype with loading, empty, error, offline, backend-hint, and metadata states. |
| Review-gated placeholder | 18 | Locked or neutral placeholder copy until product/legal/clinical/safeguarding approval is recorded. |

## Route Registry Snapshot

The table below lists stored registry metadata. Effective runtime status is
derived from the stored status plus `Review gates`; any route with review gates
is treated as a review-gated placeholder.

| ID | Screen | Primary path | Status | Aliases | Review gates | Canonical terms |
| --- | --- | --- | --- | --- | --- | --- |
| `S001` | Splash / Launch | `/launch` | sourceOnlyPlanned | - | - | - |
| `S002` | Auth Welcome | `/auth/welcome` | sourceOnlyPlanned | - | - | - |
| `S003` | Sign In | `/auth/sign-in` | sourceOnlyPlanned | - | - | - |
| `S004` | Create Account | `/auth/create-account` | sourceOnlyPlanned | - | - | - |
| `S005` | Verify Contact | `/auth/verify-contact` | sourceOnlyPlanned | - | - | - |
| `S006` | Password Recovery | `/auth/password-recovery` | sourceOnlyPlanned | - | - | - |
| `S007` | Profile Setup | `/profile/setup` | sourceOnlyPlanned | - | - | - |
| `S008` | District Picker | `/districts/picker` | sourceOnlyPlanned | - | nextGen | - |
| `S009` | App Shell / Home Tabs | `/home` | scaffolded | `/`, `/app` | - | - |
| `S010` | Global Search | `/search` | scaffolded | `/global-search` | - | - |
| `S011` | Notifications Inbox | `/notifications` | scaffolded | - | - | - |
| `S012` | Deep Link Fallback | `/deep-link/fallback` | sourceOnlyPlanned | - | - | - |
| `S013` | Home Feed | `/feed/home` | scaffolded | - | - | - |
| `S014` | For You Feed | `/feed/for-you` | sourceOnlyPlanned | `/feed` | - | - |
| `S015` | Following Feed | `/feed/following` | sourceOnlyPlanned | - | - | - |
| `S016` | Trending | `/discovery/trending` | sourceOnlyPlanned | - | - | - |
| `S017` | Vively Home | `/districts/vively` | scaffolded | - | - | - |
| `S018` | ThriveMen Home | `/districts/thrivemen` | scaffolded | - | - | - |
| `S019` | NextGen Home | `/districts/nextgen` | scaffolded | - | nextGen, parent | - |
| `S020` | MedSphere Home | `/districts/medsphere` | scaffolded | - | clinical | - |
| `S021` | HerbalNest Home | `/districts/herbalnest` | scaffolded | - | regulatory | - |
| `S022` | FitCircle Home | `/districts/fitcircle` | scaffolded | - | - | - |
| `S023` | District Detail | `/districts/:districtId` | sourceOnlyPlanned | - | - | - |
| `S024` | Topic Detail | `/topics/:topicId` | sourceOnlyPlanned | - | - | - |
| `S025` | Creator Profile Preview | `/creators/:creatorId/preview` | scaffolded | - | - | Tips |
| `S026` | Content Detail | `/content/:contentId` | sourceOnlyPlanned | - | clinical | - |
| `S027` | Live Lobby | `/live` | scaffolded | `/rooms` | - | - |
| `S028` | Live Room Viewer | `/live/rooms/:roomId` | scaffolded | `/rooms/:roomId` | - | Tips, Tipping |
| `S029` | Live Room Host | `/live/rooms/:roomId/host` | sourceOnlyPlanned | - | - | - |
| `S030` | Request To Speak | `/live/rooms/:roomId/request-to-speak` | sourceOnlyPlanned | - | - | - |
| `S031` | Live Tipping Sheet | `/live/rooms/:roomId/tips` | scaffolded | `/rooms/:roomId/tips` | - | Korapay, Paystack, Tips, Tipping |
| `S032` | Live Reconnect | `/live/reconnect` | sourceOnlyPlanned | - | - | - |
| `S033` | Support Group Directory | `/support/groups` | scaffolded | - | - | - |
| `S034` | Support Group Detail | `/support/groups/:groupId` | sourceOnlyPlanned | - | - | - |
| `S035` | Anonymous Support Thread | `/support/threads/:threadId/anonymous` | sourceOnlyPlanned | - | - | - |
| `S036` | Support Group Live Session | `/support/groups/:groupId/live` | sourceOnlyPlanned | - | crisis | - |
| `S037` | Support Moderator Queue | `/support/moderation` | sourceOnlyPlanned | - | - | - |
| `S038` | Replay Library | `/replays` | scaffolded | - | - | - |
| `S039` | Replay Detail | `/replays/:replayId` | sourceOnlyPlanned | - | - | Tips |
| `S040` | Replay Processing | `/replays/:replayId/processing` | sourceOnlyPlanned | - | - | - |
| `S041` | Replay Locked | `/replays/:replayId/locked` | sourceOnlyPlanned | - | - | - |
| `S042` | Creator Studio Home | `/creator/studio` | scaffolded | - | - | - |
| `S043` | Creator Content Manager | `/creator/content` | sourceOnlyPlanned | - | - | - |
| `S044` | Creator Scheduling | `/creator/scheduling` | sourceOnlyPlanned | - | - | - |
| `S045` | Wallet Overview | `/wallet` | scaffolded | `/wallet/overview` | - | - |
| `S046` | Add Money / Payment Method | `/wallet/add-money` | sourceOnlyPlanned | - | - | Korapay, Paystack |
| `S047` | Payment Provider Choice | `/wallet/payments/providers` | sourceOnlyPlanned | - | - | Korapay, Paystack |
| `S048` | Payment Status | `/wallet/payments/status/:paymentId` | sourceOnlyPlanned | `/payments/:paymentId/status` | - | Korapay, Paystack |
| `S049` | Transaction Detail | `/wallet/transactions/:transactionId` | sourceOnlyPlanned | - | - | Korapay, Paystack |
| `S050` | Tips History | `/wallet/tips` | sourceOnlyPlanned | - | - | Tips, Tipping |
| `S051` | Payouts Overview | `/wallet/payouts` | scaffolded | - | - | - |
| `S052` | Payout Request | `/wallet/payouts/request` | scaffolded | - | - | - |
| `S053` | Payout Review Status | `/wallet/payouts/:payoutId/review` | sourceOnlyPlanned | - | - | - |
| `S054` | Storefront Directory | `/storefronts` | scaffolded | - | - | - |
| `S055` | Storefront Catalog | `/storefronts/:storefrontId/catalog` | scaffolded | - | - | - |
| `S056` | Product Detail | `/storefronts/products/:productId` | sourceOnlyPlanned | - | regulatory | - |
| `S057` | Cart | `/cart` | sourceOnlyPlanned | - | - | - |
| `S058` | Checkout | `/checkout` | sourceOnlyPlanned | - | - | Korapay, Paystack |
| `S059` | Order Status | `/orders/:orderId/status` | sourceOnlyPlanned | - | - | - |
| `S060` | Consultation Directory | `/consultations` | scaffolded | `/healthcare/professionals` | clinical | - |
| `S061` | Professional Profile | `/professionals/:professionalId` | scaffolded | - | clinical | - |
| `S062` | Book Consultation | `/consultations/book` | scaffolded | - | clinical | - |
| `S063` | Consultation Detail | `/consultations/:consultationId` | sourceOnlyPlanned | - | clinical | - |
| `S064` | Video Consultation Lobby | `/consultations/:consultationId/video-lobby` | sourceOnlyPlanned | - | clinical | - |
| `S065` | Video Consultation Session | `/consultations/:consultationId/video` | sourceOnlyPlanned | - | clinical | - |
| `S066` | Prescription Detail | `/consultations/prescriptions/:prescriptionId` | sourceOnlyPlanned | - | clinical, prescription | - |
| `S067` | Healthcare Facility Directory | `/healthcare/facilities` | scaffolded | `/medical/facilities` | clinical | - |
| `S068` | Healthcare Facility Profile | `/healthcare/facilities/:facilityId` | sourceOnlyPlanned | `/medical/facilities/:facilityId` | clinical | - |
| `S069` | Verification Submission | `/verification/submit` | sourceOnlyPlanned | - | - | - |
| `S070` | Verification Appeal | `/verification/appeals/:appealId` | sourceOnlyPlanned | - | - | - |
| `S071` | Crisis Support | `/support/crisis` | sourceOnlyPlanned | `/crisis` | crisis, clinical | - |
| `S072` | Report Content | `/reports/new` | sourceOnlyPlanned | - | - | - |
| `S073` | Moderation Case Detail | `/moderation/cases/:caseId` | sourceOnlyPlanned | - | - | - |
| `S074` | Admin Dashboard | `/admin` | sourceOnlyPlanned | - | - | - |
| `S075` | Analytics Overview | `/analytics` | scaffolded | - | - | - |
| `S076` | Creator Metrics | `/creators/:creatorId/metrics` | scaffolded | - | - | Tips |
| `S077` | Settings | `/settings` | scaffolded | - | - | - |
| `S078` | Privacy And Consent | `/settings/privacy-consent` | sourceOnlyPlanned | - | - | - |
| `S079` | Parent/Guardian Consent | `/settings/parent-guardian-consent` | sourceOnlyPlanned | - | nextGen, parent | - |
| `S080` | Direct Messages | `/messages` | sourceOnlyPlanned | - | - | - |

## Review-Gated Metadata

Review-gated routes remain placeholders until independent review and policy
approval. Product, legal, clinical, safeguarding, and regulatory approvals are
blockers, not completed work. The registry currently gates:

- `S008`, `S019`, and `S079` for NextGen and parent/guardian consent.
- `S036` and `S071` for crisis or safety routing.
- `S020`, `S026`, and `S060` through `S068` for clinical, consultation,
  healthcare directory, and prescription boundaries.
- `S021` and `S056` for HerbalNest and product-claim regulatory review.

Review-gated metadata may be used to show locked or informational UI. It must
not be treated as approval to activate the underlying flow.

## Canonical Payment And Tipping Terms

The registry recognizes only these canonical labels for provider and
creator-economy UI copy:

- `Korapay`
- `Paystack`
- `Tips`
- `Tipping`

Routes with canonical term metadata are `S025`, `S028`, `S031`, `S039`,
`S046` through `S050`, `S058`, and `S076`.

## Unauthenticated Behavior

1. Parse target intent.
2. Store pending navigation intent locally.
3. Show sign-in state.
4. After successful auth, replay intent if permission allows.
5. If permission is denied, show the `S012` fallback route metadata.

## Constraint

Deep links are navigation intents, not backend route contracts. Do not invent
API routes from this document.
