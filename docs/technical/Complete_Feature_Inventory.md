# LifeNest — Complete Feature Inventory

*Purpose: an exhaustive, no-omissions list of what exists in the codebase — every backend module, every mobile feature area, every admin/console page — so an investor or partner can see the full surface area, not a curated highlight reel. Counted directly from the repository on 2026-07-18: **82 backend modules** (`apps/api/src/modules/`), **52 mobile feature directories** (`apps/mobile/lib/features/`), **22 admin/console pages** (`apps/admin/src/pages/`).*

*Depth of verification varies by item and is marked inline: **[deep]** = read the source and independently confirmed behavior in a prior audit pass this repo has on record; **[confirmed]** = module/directory exists and its name/adjacent code make its purpose unambiguous, but internal logic wasn't line-by-line audited; **[name-only]** = listed for completeness from the directory name alone — verify before citing specifics beyond "this exists." Nothing below is invented; every entry corresponds to a real path in the repository.*

---

## 1. Creator Economy & Social

- **`nestreel`** **[confirmed]** — short-form video/photo/reel publishing ("NestReel"), the platform's core content-posting feature.
- **`creator-content`** **[confirmed]** — creator-authored content management, distinct from the reel-posting mechanics itself.
- **`creator-economy`** **[confirmed]** — cross-cutting creator-economy orchestration (ties monetization levers together for creators).
- **`creator-subscribers`** **[confirmed]** — subscriber-relationship management for creators (who follows/subscribes to whom).
- **`feeds`** **[confirmed]** — content feed assembly/delivery.
- **`engagement`** **[confirmed]** — engagement tracking (likes, views, interaction signals feeding ranking/analytics).
- **`reactions`** **[confirmed]** — reaction primitives (likes, emoji reactions) on content.
- **`replays`** **[confirmed]** — recorded-session/stream replay storage and playback.
- **`recommendations`** **[deep]** — ranked content/room/replay recommendation engine; verified as a real input to the discovery-scoring pipeline (`RecommendationService.getRecommendedRooms`, `getReplayRecommendations`, feeding `DiscoveryCoreService`).
- **`discovery`** **[deep]** — the unified marketplace/content discovery engine (`DiscoveryCoreService`): ranks and filters cards across search results, storefronts, and recommendations by type, provider category, verification status, escrow availability, geography, price, availability, specialization, language, and more; produces themed "rails" (trusted providers, verified pharmacies, emergency-ready, nearby healthcare, storefronts, products, recommended rooms/replays); backs the topic-detail feature (structured category/tag matching with free-text fallback — audited and fixed in this engagement, see git history).
- **`search`** **[confirmed]** — underlying search index/query layer that `discovery` and `medical` search build on.
- **`nestpulse`** **[name-only]** — present in the module tree; likely an activity/pulse or trending-signal feature given the name, not independently audited.

## 2. Live & Realtime

- **`rooms`** **[deep]** — live audio/video room infrastructure with access control: FREE, SUBSCRIPTION, ONE_TIME (pay-per-entry), and INVITE_ONLY room types; server-side entitlement gate (`RoomAccessService`) confirmed wired into `joinRoom`, verified via financial-split tests covering insufficient-funds abort-before-grant and cross-room isolation.
- **`livekit`** **[confirmed]** — LiveKit integration layer (token minting, room/media transport) underlying `rooms` and `livestream-boosts`.
- **`streaming`** **[confirmed]** — general streaming infrastructure/session management.
- **`livestream-boosts`** **[confirmed]** — livestream gifting/boost mechanics (viewers send coin or NGN gifts during a live broadcast).
- **`presence`** **[confirmed]** — online/presence status tracking (who's online, in a room, etc.).
- **`realtime`** **[confirmed]** — realtime transport/event layer (WebSocket-adjacent infrastructure) underlying chat, presence, and room state.
- **`chat`** **[confirmed]** — messaging/chat feature (direct or in-room messaging).

## 3. Monetization, Wallet & Payments

- **`wallet`** **[deep]** — the platform's single financial authority. Durable Postgres balance store with `pg_advisory_xact_lock` concurrency control, SHA-256 hash-chained ledger entries, idempotent business keys (so retries never double-charge), and a fail-closed boot guard (throws if `DATABASE_URL` is set but no durable store is wired — confirmed by direct source read). Handles tip settlement, payouts, coin balances, and platform fee accrual (`platform:fees`, `platform:coins`).
- **`treasury`** **[confirmed]** — platform treasury/reserve management layered on top of the wallet ledger.
- **`tipping`** **[deep]** — universal tipping across content types (video, photo, reel, profile, livestream); commission taken via `TipCommissionConfig` (40% default, runtime-adjustable).
- **`coins`** **[deep]** — virtual coin economy: purchase, spend, and NGN-conversion (`CoinConversionService`, confirmed rate 0.8 NGN/coin + 10% conversion fee, both runtime-settable and audit-logged).
- **`posting-fees`** **[deep]** — optional per-post charge to publish photo/video/featured content (`PostingFeeConfig`); fully built, validated, and admin-settable, but ships with all fees defaulting to 0 (deliberate "built but off").
- **`subscriptions`** **[confirmed]** — recurring fan-to-creator subscriptions unlocking gated rooms/content; auto-renewal is an explicit, deliberate non-feature (subscriptions lapse and must be manually repurchased).
- **`commission-policy`** **[deep]** — per-category commission engine (`CommissionPolicyService`) that replaced a single global 40/60 split with category-specific take-rates, each capped by a configurable maximum; confirmed as the actual settlement path for storefront, escrow, and payment transactions (no hardcoded split remains anywhere in the codebase, per the Production Approval Board).
- **`payments`** **[deep]** — Paystack + Korapay payment-provider integration with automatic failover, webhook handling (duplicate-callback dedup via a "leased inbox" pattern), reconciliation, and chargeback/refund reversal — all confirmed via passing direct tests.
- **`protected-transactions`** **[deep]** — the escrow engine: create/fund/release/refund/dispute lifecycle, stale release-pending handling, double-release protection, timeout sweeps, and actor guards — all confirmed via passing direct tests. Escrow availability is looked up per-entity/per-category and surfaces as a trust signal in `discovery`.
- **`admin-economy`** **[confirmed]** — the platform-admin "Monetization" panel backend: aggregates and exposes the economy config levers (commission rates, coin conversion, posting fees, etc.) for no-deploy adjustment.

## 4. Healthcare Marketplace

- **`consultations`** **[deep]** — the core clinical data substrate (read in full, 5,488+ lines): consultation booking (mode, delivery type, urgency, status lifecycle), clinical intake records, clinical notes, clinical attachments (checksum-verified, quarantine/moderation state, legal-hold flags, signed-URL access with expiry), a full prescription lifecycle (draft → clinician_review → approved → issued → sent_to_pharmacy → dispensed), lab test orders (including an abnormal-result escalation branch requiring clinician review), a clinical access-lineage audit ledger with emergency-override tracking, and a continuity-snapshot API assembling a patient's full clinical history in one view. A prescription foreign-key race and a related journey defect found in an earlier E2E run were fixed and re-validated end-to-end (commit `6e17c9a`, 2026-07-03).
- **`medical`** **[confirmed]** — broader medical-domain services (search indexing, provider-marketplace surfacing) that `consultations` and `discovery` build on.
- **`health`** **[confirmed]** — general health-domain services distinct from the clinical consultation record.
- **`health-vault`** **[confirmed — known limitation]** — patient-managed personal health record, separate from the provider-authored clinical record in `consultations`. Its own policy object declares `persistence: 'in_memory_until_restart'` — a real, self-disclosed gap for anything framed as a durable health-record system.
- **`hospitals`** **[confirmed]** — hospital entity records and management.
- **`hospital-directory`** **[deep]** — hospital directory with a full registration → review → approval/rejection/suspension lifecycle (submitted → in_review → approved/rejected/suspended, with re-application and reinstatement paths); every mutation write-through persisted, state survives restart by hydrating from durable rows, and returned records are immutable snapshots — all confirmed via passing direct tests.
- **`lab-directory`** **[confirmed]** — laboratory directory and discovery, parallel to `hospital-directory`.
- **`appointments`** **[confirmed]** — appointment booking for hospitals/labs/providers, distinct from the consultation-booking flow in `consultations`.
- **`pharmacy-verification`** **[deep]** — Nigeria-specific pharmacy regulatory verification: NAFDAC registration numbers, premises license, superintendent pharmacist license, plus an appeals workflow for rejected verifications.
- **`herbal-medicine`** **[confirmed]** — herbal/alternative-care content and surfaces (backs the mobile "HerbalNest" experience).
- **`visit-safety`** **[confirmed]** — visit-safety tooling (present, basic shape confirmed; not independently deep-audited for this inventory).
- **`healthcare-marketplace`** **[confirmed]** — cross-cutting healthcare-marketplace orchestration tying the above together.
- **`healthcare-marketplace-ops`** **[confirmed]** — operational tooling for the healthcare marketplace, including a "pilot freeze" mechanism (`@PilotFreezeCheck` decorator, seen gating the `discovery` controller) that can disable specific marketplace surfaces without a deploy.

## 5. Institutions, Organizations & Commerce

- **`organizations`** **[confirmed]** — the org entity model underlying the institution "Console": pharmacies, labs, hospitals, gyms, and wellness brands as self-serve organizations, authorized by org membership + capability grants rather than the platform-admin role.
- **`org-commerce`** **[deep]** — organization service-listing and escrow-backed booking commerce, with its own commission config (`OrgCommerceCommissionConfig`, 10% default, runtime-adjustable).
- **`storefronts`** **[deep]** — pharmacy/organization storefronts with durable inventory: store creation, product catalog, paid orders, all escrow-backed and durably persisted (write-through + boot-time hydration, matching the durability bar used elsewhere in the platform).
- **`inventory`** **[confirmed]** — inventory/stock management underlying storefront product listings (stock levels, low-stock flags).

## 6. Identity, Trust, Verification & Compliance

- **`auth`** **[deep]** — authentication core: registration, login, session management, JWT strategy (re-reads role from the DB per request — the mechanism that lets role elevation take effect without re-login), refresh-token replay protection, concurrent-refresh handling, trusted devices, and account-recovery flow — all confirmed via passing direct tests.
- **`verification`** **[deep]** — the professional/institution verification pipeline, including `role-elevation.service.ts`: automatically elevates a verified subject's platform role (professional→doctor, pharmacy→pharmacist, lab→laboratory, hospital→hospital, creator→creator) on approval, with downgrade protection (never reduces privilege, never touches admin/moderator) and idempotent re-application.
- **`professionals`** **[confirmed]** — professional (doctor/nurse/etc.) entity records, specialties, languages, and discovery eligibility, consumed by `discovery` and `consultations`.
- **`users`** **[confirmed]** — core user entity/account model.
- **`privacy`** **[confirmed]** — privacy-related controls/settings (present; not independently deep-audited for this inventory).
- **`security`** **[confirmed]** — security tooling: the platform-admin "Security" panel surfaces suspicious signals and rate-limit buckets from this module.
- **`moderation`** **[confirmed]** — content/user moderation actions and workflow.
- **`ai-moderation`** **[confirmed]** — automated moderation signal generation (flagging, not necessarily final action — final moderation decisions run through `moderation`).
- **`audit`** **[confirmed]** — the platform-wide audit log, surfaced in the admin panel.

## 7. Life Network, Community & Support

- **`life-credits`** **[confirmed]** — Life Credits loyalty currency: earn/redeem, explicitly non-cashable (1 credit = ₦1 discount at checkout, never withdrawable) — a deliberate design boundary, not a gap.
- **`donor`** **[confirmed]** — donor card and donor-facing features (part of the "Life Network").
- **`eligibility`** **[deep]** — the donation-eligibility rules engine (`eligibility.core.ts`): blood/plasma/platelet/stem-cell/bone-marrow/cord-blood eligibility checks against permanent deferrals (HIV/hepatitis-positive), facility-review thresholds (age, weight), and temporary deferrals with calculated next-eligible dates (recent malaria, pregnancy/postpartum, recent tattoo/piercing/surgery, recent high-risk travel, feeling unwell) — entirely deterministic, educational-only, never a final clearance.
- **`community`** **[confirmed]** — general community features (groups, discussion) distinct from `support-groups`.
- **`support-groups`** **[confirmed]** — structured peer support-group functionality, including a "Support Group Live Session" surface (one of the four screens whose compliance review gate was cleared per the 2026-07-17 Production Approval Board, with an explicit crisis-safety routing sign-off).
- **`support-escalations`** **[confirmed]** — escalation handling for support cases (surfaced as its own admin panel section).
- **`support-ai`** **[deep]** — includes an independent keyword-based high-risk/crisis detector that force-gates auto-replies to human review — a separate safety mechanism from the main `assistant` module, specifically for crisis-signal detection.
- **`awareness`** **[confirmed]** — awareness/educational content campaigns (health topics, donor drives, etc.).
- **`exercise`** **[deep]** — a fitness/wellness program listing service (`ExerciseService.listExercisePrograms()`), currently returning a small fixed set of named programs (e.g. "Prenatal Exercise," "Fat Loss Bootcamp," "Men Strength Training"); a minimal service, not a full fitness-tracking system as of this read.

## 8. AI & Assistant

- **`assistant`** **[deep]** — "Ask LifeNest" (mobile) / "Setup copilot" (Console). Institution-console context returns a static onboarding reply. Donation-eligibility content is intercepted and resolved entirely in-process by the `eligibility` rules engine — by design, never sent externally, since it can include HIV/hepatitis/pregnancy/surgery disclosures. Symptom-triage and general conversation optionally route through a real Anthropic LLM call (`assistant-llm.client.ts`) when `ANTHROPIC_API_KEY` is configured, forced via `tool_choice` into a fixed 2-tool set (`specialist_triage`, `general_reply`) so it can never emit unconstrained clinical text; falls back to a deterministic keyword router if the key is unset or the call fails/times out. Whether the key is set in the live production environment has not been verified.
- **`ai`** **[confirmed]** — broader AI-related services (report-interpretation and medicine-recognition service files confirmed present here; wired into a `ProfessionalReviewTriageEscalation` path that forces any AI-assisted specialist suggestion through mandatory professional review with a fixed non-diagnostic disclaimer — internal logic depth not independently audited beyond that wiring).
- **`ai-recommendations`** **[name-only]** — present in the module tree; likely AI-flavored recommendation logic distinct from the deterministic `recommendations` module; not independently audited.

## 9. Notifications & Communications

- **`notifications`** **[confirmed]** — in-app notification generation and delivery.
- **`push`** **[deep]** — push notification delivery: real FCM provider integration, confirmed to deliver via provider and record real provider message IDs, with terminal (non-retryable) handling for missing device tokens or unconfigured providers, retryable handling for thrown errors or zero-success-with-live-tokens, partial-delivery recording with invalid-token cleanup, and content-preview policies (`none`/`generic`/`safe_summary`) — all confirmed via passing direct tests. Depends on the `UserDevice` migration and Firebase credentials, both currently deploy-pending.
- **`email`** **[deep]** — transactional email: templated verification/password-reset emails with tokenized links, HTML-escaping to prevent injection, provider dispatch with message-ID tracking, and terminal/retryable failure classification — all confirmed via passing direct tests, including a live Resend-API integration test. Blocked in production only by the lack of a DNS-verified sending domain.
- **`sms`** **[confirmed — currently unused]** — an SMS provider stub exists but is not imported anywhere in the codebase; OTP delivery uses email, not SMS.
- **`firebase`** **[confirmed]** — Firebase integration layer underlying push notifications.

## 10. Platform Infrastructure & Operations

- **`analytics`** **[confirmed]** — event tracking across the platform (discovery searches, filter usage, healthcare-intent signals, etc. all flow through here).
- **`feature-flags`** **[deep]** — a complete feature-flag system (service, guard, decorator, controller). Actively enforced via `@RequireFeature` on 6 controllers (organizations, org-commerce, eligibility, donor, life-credits, assistant) — Life Network/Console-adjacent surfaces are flag-gated in practice. Not yet applied to the core clinical path (consultations, prescriptions, lab orders, pharmacy verification).
- **`media`** **[confirmed]** — media asset handling (uploads, references) underlying storage and transcoding.
- **`transcoding`** **[confirmed]** — video/media transcoding pipeline for uploaded content.
- **`storage`** **[deep]** — signed object storage (Cloudflare R2): signed upload/download/delete operations, quarantine handling, blocked-download enforcement, media scan/transcode/manifest generation, playback policy, and delete enforcement — all confirmed via passing direct tests. Live rehearsal against real R2 credentials is still pending (a Conditionally Approved item, not a code gap).
- **`redis`** **[confirmed]** — Redis client/connection layer underlying BullMQ queues, presence, and caching.
- **`operational-outbox`** **[confirmed]** — an outbox pattern implementation for reliable event dispatch (confirmed present via E2E test output referencing outbox dispatch/recovery/claim counts).
- **`observability`** **[confirmed]** — structured logging/metrics surfaced in the platform-admin "Observability" panel.
- **`system-health`** **[confirmed]** — health/readiness check infrastructure (`/api/ready`-style endpoints).
- **`content-license`** **[confirmed]** — content-licensing/rights management (has a dedicated Console page, `content-licenses.tsx`, and a mobile feature directory).

---

## 11. Mobile App (Flutter) — Client Feature Surfaces

*52 feature directories under `apps/mobile/lib/features/`, each a client-side surface consuming one or more of the backend modules above (naming deliberately mirrors the backend where the domain matches).*

`admin`, `analytics`, `appointments`, `assistant`, `auth`, `awareness`, `cart`, `chat`, `coins`, `community`, `consultations`, `content_license`, `creator_dashboard`, `creator_studio`, `discovery`, `feed`, `health_ai`, `health_vault`, `herbalnest`, `home`, `hospitals`, `life_network`, `live`, `livestream`, `medical`, `moderation`, `notifications`, `onboarding`, `payments`, `pharmacy`, `preview`, `profile`, `profiles`, `protected_transactions`, `replays`, `rooms`, `route_depth`, `route_previews`, `search`, `settings`, `splash`, `storefronts`, `subscriptions`, `support`, `thrivemen`, `tipping`, `verification`, `wallet`, plus four numbered feature waves (`wave3`, `wave4`, `wave5`, `wave6`) that appear to bundle later-phase feature sets rather than a single domain.

Notable client-only surfaces without an obvious 1:1 backend module name:
- **`health_ai`** — report-interpretation UI (confirmed present: repository, screen, safety-panel, and result-panel files) with an explicit AI-confidence disclaimer widget; consumes the `ai` module's report-interpretation service. Internal wiring depth not independently audited.
- **`route_depth`** / **`route_previews`** — internal navigation-testing/preview tooling (route inventory, example routes) rather than end-user features.
- **`thrivemen`** — a distinct wellness-brand-style surface (parallel in structure to `herbalnest`), not independently deep-audited for this inventory.
- **`cart`**, **`onboarding`**, **`preview`**, **`settings`**, **`splash`**, **`profiles`** — standard app-shell/e-commerce/onboarding surfaces, self-explanatory from the name.

Confirmed platform-wide quality signal: `flutter analyze` returns **0 issues**; `flutter test` returns **278 passed, 0 failed** (per the 2026-07-17 Production Approval Board).

---

## 12. Admin Panel & Institution Console (Next.js)

*22 page files under `apps/admin/src/pages/`, split between the platform-admin panel and the org-scoped institution "Console."*

**Platform admin** (platform-admin-role-gated):
- `analytics` — creator & platform economy dashboards.
- `audit` — the audit-log viewer (backed by the `audit` module).
- `creator-economy` — creator-economy management surface.
- `hospitals` — hospital administration.
- `monetization` — all revenue-lever configuration (commission rates, coin conversion, posting fees) with no-deploy live adjustment.
- `moderation` — moderation queue/actions.
- `observability` — structured logs/metrics/readiness surfaced for ops.
- `payments-ops` — payment provider configuration, webhook receipts, reconciliation, split preview.
- `protected-transactions` — escrow oversight.
- `reports` — reporting surface.
- `revenue` — revenue reporting/breakdown.
- `rooms` — room administration/oversight.
- `security` — suspicious-signal and rate-limit-bucket monitoring.
- `store` — a store-specific admin view (has its own login, `[id]` detail page, and index).
- `support-escalations` — escalation case management.
- `treasury` — platform treasury oversight.
- `verifications` — professional/institution verification review queue.
- `auth/login` — platform-admin login.

**Institution Console** (`/console/*`, org-membership + capability-grant authorized, not platform-admin role):
- `console/index` — overview.
- `console/profile` — organization profile & branches.
- `console/staff` — staff & seats management.
- `console/inventory` — inventory + alerts.
- `console/billing` — billing/plan management.
- `console/verification` — organization verification status.
- `console/services` — service listings & analytics.
- `console/assistant` — the "Setup copilot" AI assistant surface.
- `console/onboarding` — guided org onboarding flow.
- `console/routing` — service/booking routing configuration.
- `console/prescriptions` — prescription-related console view (pharmacy organizations).
- `console/content-licenses` — content-licensing management.
- `console/login` — Console login.

---

## 13. Explicit Non-Features (deliberate scope exclusions, not gaps)

Stated plainly so nothing here is mistaken for unfinished work:

- **Subscription auto-renewal** — subscriptions lapse and must be manually repurchased. A deliberate product decision, confirmed by direct user confirmation in this engagement, not a missing build.
- **Cashable Life Credits** — Life Credits are a loyalty/discount currency only, never withdrawable as cash, by design.
- **SMS-based OTP** — OTP/transactional messaging uses email; the `sms` module exists but is intentionally unused.

---

## How to Use This Inventory

- For **implementation depth and current known gaps** (health-vault persistence, feature-flag clinical-core coverage, live-infrastructure rehearsal status), see [Product_Roadmap.md](../market/Product_Roadmap.md) and [Product_Whitepaper.md](Product_Whitepaper.md).
- For **the money-movement architecture** specifically (wallet, ledger, payments, escrow), see [Technical_Whitepaper.md](Technical_Whitepaper.md) and [System_Architecture.md](System_Architecture.md).
- For **security/compliance posture**, see [Security.md](Security.md).
- For **the AI assistant's actual capabilities and limits**, see [AI_Architecture.md](AI_Architecture.md).
- **[name-only] and unaudited-depth items above are exactly that** — confirmed to exist as real code paths, not confirmed line-by-line. Treat any specific behavioral claim about them as needing verification before repeating externally; treat their *existence* as solid (each corresponds to a real, counted directory in the repository as of 2026-07-18).
