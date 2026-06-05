# LifeNest UI Screen Inventory

Date: 2026-05-26
Owner: UI Docs worker
Status: 80-ROUTE DISPATCHER ACTIVE - EFFECTIVE ROUTE BREAKDOWN VERIFIED
Last verification command: targeted `rg` stale-phrase checks for routing, screenshot, preview, and approval wording
Unresolved blockers: full router package selection and production route ownership remain pending; sensitive NextGen, crisis, clinical, prescription, regulatory, and parent/guardian approvals remain blockers. Claude screenshot sync/check and strict web preview reachability checks are available.

## Inventory Rules

Each screen tracks: screen ID, owning wave, primary source area, route/deep-link intent, backend dependencies, risk dependencies, empty/loading/error/offline/permission states, auth expiry behavior, responsive behavior, accessibility notes, implementation status, and screenshot/test status.

## Dispatcher Snapshot

The lightweight dispatcher is active for all 80 registered UI routes:

| Effective route state | Count | Runtime behavior |
| --- | ---: | --- |
| Scaffolded routes | 22 | Open concrete static shells through the dispatcher. |
| Planned route-preview routes | 40 | Open the reusable route-preview prototype surface with honest pending states. |
| Review-gated placeholders | 18 | Open locked or neutral placeholders until product/legal/clinical/safeguarding approval is complete. |

The stored registry status may differ from the effective status when a route has review gates; gated routes stay placeholders even if their nearest shell is scaffolded.

## Existing Source Areas

| Area | Existing source paths | Status |
| --- | --- | --- |
| App shell and account | `apps/mobile/lib/navigation/**`, `apps/mobile/lib/core/navigation/**`, `apps/mobile/lib/features/profile/**`, `apps/mobile/lib/features/settings/**` | runnable shell/goldens; 80-route dispatcher active; auth remains planned route-preview work |
| Home/feed/search | `apps/mobile/lib/features/home/**`, `apps/mobile/lib/features/feed/**`, `apps/mobile/lib/features/discovery/**`, `apps/mobile/lib/features/search/**` | Wave 2 static shells implemented and tested |
| Districts | `apps/mobile/lib/features/Vively/**`, `apps/mobile/lib/features/thrivemen/**`, `apps/mobile/lib/features/nextgen/**`, `apps/mobile/lib/features/herbalnest/**`, `apps/mobile/lib/features/fitcircle/**`, `apps/mobile/lib/features/districts/**` | static district shells implemented; NextGen review-gated |
| Live/support/replays | `apps/mobile/lib/features/live/**`, `apps/mobile/lib/features/livestream/**`, `apps/mobile/lib/features/rooms/**`, `apps/mobile/lib/features/support/**`, `apps/mobile/lib/features/community/**`, `apps/mobile/lib/features/replays/**` | Wave 3 static shell implemented and tested |
| Creator | `apps/mobile/lib/features/creator/**`, `apps/mobile/lib/features/creator_dashboard/**`, `apps/mobile/lib/features/creator_economy/**`, `apps/mobile/lib/features/creator_studio/**` | Wave 3/4/6 static shells implemented and tested |
| Wallet/Tips | `apps/mobile/lib/features/wallet/**`, `apps/mobile/lib/features/tipping/**` | Wave 4 static shell implemented and tested; Korapay/Paystack only |
| Storefronts | `apps/mobile/lib/features/storefronts/**` | Wave 4/6 static shells implemented and tested; no store Tips/Tipping controls |
| Consultations/healthcare | `apps/mobile/lib/features/consultations/**`, `apps/mobile/lib/features/appointments/**`, `apps/mobile/lib/features/hospitals/**`, `apps/mobile/lib/features/laboratories/**`, `apps/mobile/lib/features/professionals/**` | Wave 5 static/review-gated healthcare shell implemented and tested |
| Trust/admin/analytics/notifications | `apps/mobile/lib/features/moderation/**`, `apps/mobile/lib/features/trust/**`, `apps/mobile/lib/features/analytics/**`, `apps/mobile/lib/features/notifications/**` | Wave 6 static/review-gated operations shell implemented and tested |

## Status Labels

- `static shell implemented` means the UI surface is visible in a static preview shell, but may not yet have a standalone route, backend wiring, or release-ready copy.
- `review-gated placeholder` means the surface intentionally stays locked or neutral until product/legal/clinical/safeguarding review is complete.
- `planned route-preview implemented` means the route opens the reusable route-preview prototype with loading, empty, error, offline, locked, backend-hint, and metadata states, but still needs its dedicated production shell and backend wiring.
- `route metadata implemented` means `apps/mobile/lib/core/navigation/lifenest_route_registry.dart` registers the screen and deep-link metadata; the active lightweight dispatcher can open it as either a scaffolded shell, planned route preview, or review-gated placeholder.

## Wave 1 - Foundation And Account

| ID | Screen | Primary source area | Implementation status | Screenshot/test status |
| --- | --- | --- | --- | --- |
| S001 | Splash / Launch | app shell | planned route-preview implemented | `lifenest_route_dispatcher_test.dart` |
| S002 | Auth Welcome | account | planned route-preview implemented | `lifenest_route_dispatcher_test.dart` |
| S003 | Sign In | account | planned route-preview implemented | `lifenest_route_dispatcher_test.dart` |
| S004 | Create Account | account | planned route-preview implemented | `lifenest_route_dispatcher_test.dart` |
| S005 | Verify Contact | account | planned route-preview implemented | `lifenest_route_dispatcher_test.dart` |
| S006 | Password Recovery | account | planned route-preview implemented | `lifenest_route_dispatcher_test.dart` |
| S007 | Profile Setup | profile | planned route-preview implemented | `lifenest_route_dispatcher_test.dart` |
| S008 | District Picker | districts | static shell implemented | `app_shell_test.dart` |
| S009 | App Shell / Home Tabs | navigation | implemented | `app_shell_test.dart`; shell goldens |
| S010 | Global Search | search | static shell implemented | `app_shell_test.dart` |
| S011 | Notifications Inbox | notifications | static placeholder implemented | `wave6_shells_test.dart`; profile hub |
| S012 | Deep Link Fallback | navigation | route metadata implemented | `lifenest_route_registry_test.dart`; dispatcher active; full router package selection remains a blocker |

## Wave 2 - Home, Feed, Districts, Discovery

| ID | Screen | Primary source area | Implementation status | Screenshot/test status |
| --- | --- | --- | --- | --- |
| S013 | Home Feed | home/feed | static shell implemented | `home_feed_shell_test.dart`; shell goldens |
| S014 | For You Feed | feed/discovery | static shell implemented | `app_shell_test.dart` |
| S015 | Following Feed | feed | static tab placeholder implemented | `app_shell_test.dart`; source smoke |
| S016 | Trending | discovery | static topic rail implemented | source smoke; shell goldens |
| S017 | Vively Home | districts | static district shell implemented | `wave3_shells_test.dart`; `app_shell_test.dart` |
| S018 | ThriveMen Home | districts | static district shell implemented | `wave3_shells_test.dart` |
| S019 | NextGen Home | districts | review-gated placeholder implemented | `home_feed_shell_test.dart`; `wave3_shells_test.dart` |
| S020 | MedSphere Home | healthcare/districts | static/review-gated shell implemented | `home_feed_shell_test.dart`; `wave5_shells_test.dart` |
| S021 | HerbalNest Home | districts/storefronts | static/regulatory placeholder implemented | `home_feed_shell_test.dart`; `wave4_shells_test.dart` |
| S022 | FitCircle Home | districts | static district shell implemented | `wave3_shells_test.dart` |
| S023 | District Detail | districts | static district template implemented | `wave3_shells_test.dart` |
| S024 | Topic Detail | discovery | static topic placeholder implemented | source smoke |
| S025 | Creator Profile Preview | profile/creator | static creator preview implemented | `home_feed_shell_test.dart`; `wave6_shells_test.dart` |
| S026 | Content Detail | feed | static content-card placeholder implemented | `home_feed_shell_test.dart`; `app_shell_test.dart` |

## Wave 3 - Live, Support, Replays, Creator

| ID | Screen | Primary source area | Implementation status | Screenshot/test status |
| --- | --- | --- | --- | --- |
| S027 | Live Lobby | live/rooms | static shell implemented | `wave3_shells_test.dart`; `app_shell_test.dart` |
| S028 | Live Room Viewer | live | static room player implemented | `wave3_shells_test.dart` |
| S029 | Live Room Host | live | static host controls implemented | `wave3_shells_test.dart` |
| S030 | Request To Speak | live | static queue placeholder implemented | `wave3_shells_test.dart` |
| S031 | Live Tipping Sheet | tipping/live | static Tips/Tipping eligibility implemented | `wave3_shells_test.dart`; `wave4_shells_test.dart` |
| S032 | Live Reconnect | live | static reconnect/offline state implemented | `wave3_shells_test.dart` |
| S033 | Support Group Directory | support/community | static shell implemented | `wave3_shells_test.dart` |
| S034 | Support Group Detail | support/community | static shell implemented | `wave3_shells_test.dart` |
| S035 | Anonymous Support Thread | support/community | static privacy placeholder implemented | `wave3_shells_test.dart` |
| S036 | Support Group Live Session | support/live | static room placeholder implemented | `wave3_shells_test.dart` |
| S037 | Support Moderator Queue | support/moderation | static moderation placeholder implemented | `wave6_shells_test.dart` |
| S038 | Replay Library | replays/live | static shell implemented | `wave3_shells_test.dart` |
| S039 | Replay Detail | replays/live | static replay placeholder implemented | `wave3_shells_test.dart` |
| S040 | Replay Processing | replays/live | static processing/failure state implemented | `wave3_shells_test.dart` |
| S041 | Replay Locked | replays/live | static locked state implemented | `wave3_shells_test.dart` |
| S042 | Creator Studio Home | creator/creator_studio | static creator shell implemented | `wave4_shells_test.dart`; `wave6_shells_test.dart` |
| S043 | Creator Content Manager | creator/creator_studio | static upload/content placeholder implemented | `wave6_shells_test.dart` |
| S044 | Creator Scheduling | creator/creator_studio | static scheduling/setup placeholder implemented | `wave3_shells_test.dart`; `wave6_shells_test.dart` |

## Wave 4 - Wallet, Storefronts, Commerce, Booking

| ID | Screen | Primary source area | Implementation status | Screenshot/test status |
| --- | --- | --- | --- | --- |
| S045 | Wallet Overview | wallet | static shell implemented | `wave4_shells_test.dart` |
| S046 | Add Money / Payment Method | wallet | static payment rail implemented | `wave4_shells_test.dart` |
| S047 | Payment Provider Choice | wallet | static Korapay/Paystack choice implemented | `wave4_shells_test.dart` |
| S048 | Payment Status | wallet | static payment states implemented | `wave4_shells_test.dart` |
| S049 | Transaction Detail | wallet | static transaction-state placeholder implemented | `wave4_shells_test.dart` |
| S050 | Tips History | wallet/tipping | static creator Tips summary implemented | `wave4_shells_test.dart` |
| S051 | Payouts Overview | wallet/creator_economy | static shell implemented | `wave4_shells_test.dart` |
| S052 | Payout Request | wallet/creator_economy | static payout-action placeholder implemented | `wave4_shells_test.dart` |
| S053 | Payout Review Status | wallet/creator_economy | static review state implemented | `wave4_shells_test.dart` |
| S054 | Storefront Directory | storefronts | static shell implemented | `wave4_shells_test.dart`; no store Tips/Tipping source assertion |
| S055 | Storefront Catalog | storefronts | static shell implemented | `wave4_shells_test.dart`; no store Tips/Tipping source assertion |
| S056 | Product Detail | storefronts | static product shell implemented | `wave4_shells_test.dart`; no store Tips/Tipping source assertion |
| S057 | Cart | storefronts | static cart shell implemented | `wave4_shells_test.dart` |
| S058 | Checkout | storefronts/wallet | static checkout shell implemented | `wave4_shells_test.dart` |
| S059 | Order Status | storefronts/wallet | static order state implemented | `wave6_shells_test.dart` |
| S060 | Consultation Directory | consultations/professionals | static/review-gated shell implemented | `wave5_shells_test.dart` |
| S061 | Professional Profile | professionals | static/review-gated shell implemented | `wave5_shells_test.dart` |
| S062 | Book Consultation | consultations/appointments | static/review-gated shell implemented | `wave5_shells_test.dart` |

## Wave 5 - Healthcare, Trust, Admin, Analytics

| ID | Screen | Primary source area | Implementation status | Screenshot/test status |
| --- | --- | --- | --- | --- |
| S063 | Consultation Detail | consultations/appointments | static/review-gated shell implemented | `wave5_shells_test.dart` |
| S064 | Video Consultation Lobby | consultations | review-gated placeholder implemented | `wave5_shells_test.dart` |
| S065 | Video Consultation Session | consultations | review-gated placeholder implemented | `wave5_shells_test.dart` |
| S066 | Prescription Detail | consultations | review-gated placeholder implemented | `wave5_shells_test.dart` |
| S067 | Healthcare Facility Directory | hospitals/laboratories/search | static/review-gated shell implemented | `wave5_shells_test.dart` |
| S068 | Healthcare Facility Profile | hospitals/laboratories/professionals | static/review-gated shell implemented | `wave5_shells_test.dart` |
| S069 | Verification Submission | trust/moderation | static verification placeholder implemented | `wave6_shells_test.dart`; healthcare shell source |
| S070 | Verification Appeal | trust/moderation | static appeals shell implemented | `wave6_shells_test.dart` |
| S071 | Crisis Support | support/trust | review-gated placeholder implemented | `wave6_shells_test.dart`; healthcare shell source |
| S072 | Report Content | moderation/trust | static report/moderation placeholder implemented | `wave6_shells_test.dart` |
| S073 | Moderation Case Detail | moderation/trust | static moderation shell implemented | `wave6_shells_test.dart` |
| S074 | Admin Dashboard | moderation/trust/analytics | static admin/operator shell implemented | `wave6_shells_test.dart` |
| S075 | Analytics Overview | analytics | static analytics shell implemented | `wave4_shells_test.dart`; `wave6_shells_test.dart` |
| S076 | Creator Metrics | analytics/creator_dashboard | static creator metrics shell implemented | `wave4_shells_test.dart`; `wave6_shells_test.dart` |

## Wave 6 - Settings, Consent, Communications

| ID | Screen | Primary source area | Implementation status | Screenshot/test status |
| --- | --- | --- | --- | --- |
| S077 | Settings | settings | static shell implemented | `wave6_shells_test.dart` |
| S078 | Privacy And Consent | settings/profile | static consent placeholder implemented | `wave6_shells_test.dart` |
| S079 | Parent/Guardian Consent | nextgen/settings | review-gated placeholder implemented | `wave6_shells_test.dart` |
| S080 | Direct Messages | profile/notifications | static messaging shell implemented | `wave6_shells_test.dart` |

## Priority Acceptance Work

1. Keep the 80-screen list synchronized with `docs/UI_SCREEN_BIBLE.md`.
2. Keep the effective dispatcher split current: 22 scaffolded, 40 planned route-preview, and 18 review-gated placeholder routes.
3. Keep planned route previews state-complete while dedicated production shells are added.
4. Treat FYP ranking, video metadata, upload limits, deep links, notifications, payout review, appeals, healthcare directories, NextGen, crisis, prescriptions, DMs, and financial flows as dependency-backed screens.
5. Preserve canon: Vively, Korapay/Paystack, and Tips/Tipping.
6. Keep the active lightweight dispatcher separate from release-ready route ownership until the full app router is selected.
