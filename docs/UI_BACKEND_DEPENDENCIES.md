# LifeNest UI Backend Dependencies

Date: 2026-05-27
Owner: UI Docs worker
Status: ACTIVE EXPANDED REGISTER - PHASE 1 FOUNDATIONS RECORDED
Last source checks: `node scripts\check-canon.mjs`, `node scripts\check-production-hardening.mjs`, and `node scripts\check-feature-smoke.mjs` passed 2026-05-27.
Unresolved blockers: product, backend, legal, clinical, safeguarding, and payments decisions listed below remain open unless explicitly marked otherwise.

## Phase 1 Implemented Backend Foundations

- REST routing is aligned on the canonical `/api` base: Nest sets a global `api` prefix, shared route contracts expose `API_BASE_PATH = '/api'`, and mobile local REST config targets `http://host:3000/api`.
- Auth now has Prisma-backed `User`, `RefreshToken`, `OtpChallenge`, and `DeviceSession` writes. Public registration forces `role: 'user'`, refresh tokens are hashed and rotated, and access tokens carry session/device identifiers. Audit events and rate-limit/security signals still use local memory.
- Global auth, roles, and consent guards are registered, with `@Public()` used for bootstrap endpoints. Some business controllers still need route-level owner/admin review.
- Consent and PHI primitives exist through Prisma-backed `ConsentGrant`, `SensitiveHealthRecord`, `ConsentGuard`, and AES-256-GCM PHI helpers. They do not approve NextGen, parent/guardian, crisis, clinical, prescription, or direct-message policy.
- Queue topology and runtime scaffolding exist: BullMQ queue names are registered, `infrastructure/bullmq` documents payload/idempotency/dead-letter contracts, bounded placeholder processors validate queue payloads, and the worker exposes `/healthz` plus `/readyz`. Domain mutations for replay/media/push/moderation remain unresolved.
- Wallet/payment persistence mirrors exist: wallet ledger entries, payouts, payment transactions, webhook receipts, and reconciliation reports upsert to Prisma while local maps remain the runtime source. Korapay/Paystack canon, 40/60 split validation, payment-to-wallet settlement, webhook idempotency, and no-store-Tips backend guards are present, but provider callback tests, durable source-of-truth semantics, and final payout/reconciliation policy remain open.

## Dependency Register

| ID | Owner | Affected UI | Needed capability | Current fallback | Severity | Status |
| --- | --- | --- | --- | --- | --- | --- |
| DEP-001 | UI-3 | Home Feed, For You Feed, Trending | FYP ranking contract with eligible content types, weights, suppression rules, and explanation tags. | Generic chronological/mixed feed labels. | degraded | open |
| DEP-002 | UI-4/UI-5 | Live Room Viewer, Replay Detail, Replay Processing | Video metadata for duration, thumbnail, captions, transcript state, processing status, moderation hold, and entitlement. | Source-only metadata placeholders. | degraded | open |
| DEP-003 | UI-5/UI-7/UI-8 | Profile Setup, Creator Content Manager, Book Consultation, Verification Submission | Upload limits for images, video, documents, evidence, retry, expiry, and review SLA. | Configurable labels without hardcoded limits. | degraded | open |
| DEP-004 | UI-3/UI-8 | NextGen Home, Parent/Guardian Consent, Privacy And Consent | Parent/guardian policy for consent request, verification, revocation, visibility, retention, audit trail, and mapping to generic consent grants. | Prisma `ConsentGrant` exists; guarded placeholder still collects no sensitive youth data. | blocker | open - review gated |
| DEP-005 | UI-1/UI-8 | Deep Link Fallback, Notifications Inbox, every detail screen | Deep-link contract with authorization, expired-link handling, missing target fallback, route ownership, and `/api` target mapping. | `/api` REST base is aligned; safe fallback screen and route-intent docs remain. | degraded | open |
| DEP-006 | UI-8 | Notifications Inbox, Creator Scheduling, Order Status, Consultation Detail | Notification routing contract for channel, priority, target route, delivery, read, failure, worker delivery, and quiet-hour behavior. | Queue payload contract is reserved; in-app inbox only; no final routing claims. | degraded | open - Phase 1 partial |
| DEP-007 | UI-8 | Admin Dashboard, Moderation Case Detail, Support Moderator Queue | Admin dashboard read scopes for safety, payout, verification, content, exports, and audit logs. | Audit/security/search indexing are guarded; dashboard scope shells stay source-only. | blocker | open |
| DEP-008 | UI-6 | Payouts Overview, Payout Request, Payout Review Status | Payout review lifecycle: draft, submitted, under review, approved, paid, rejected, reversed, resubmitted, and reviewer-owned transitions. | Payouts mirror to Prisma, but UI keeps pending/review labels only. | blocker | open - Phase 1 partial |
| DEP-009 | UI-7/UI-8 | Verification Appeal, Moderation Case Detail, Payout Review Status | Appeals contract for evidence uploads, reviewer SLA, outcomes, notifications, and reopen rules. | Appeal placeholder without submission. | blocker | open |
| DEP-010 | UI-7 | Consultation Directory, Professional Profile, Healthcare Facility Directory/Profile | Healthcare directories with verification state, specialties, availability, services, location, and stale-data flags. | Static directory cards with unverified labels. | degraded | open |
| DEP-011 | UI-3 | NextGen Home, District Picker, Parent/Guardian Consent | NextGen entitlement and safety policy for access, content eligibility, crisis routing, consent scopes, and minor/guardian relationships. | Generic consent/guardian schema exists; gate screen still collects no youth-sensitive data. | blocker | open - review gated |
| DEP-012 | UI-3/UI-8 | Parent/Guardian Consent | Parental consent record shape, renewal, revocation, notification, audit events, and reviewer-approved retention. | Generic `ConsentGrant` create/revoke exists; policy-pending state remains. | blocker | open - review gated |
| DEP-013 | UI-4/UI-8 | Crisis Support, Support Group Live Session, Anonymous Support Thread | Crisis destination, escalation event schema, SLA, availability copy, and safe fallback. | Non-final safety information only. | blocker | open |
| DEP-014 | UI-7 | Prescription Detail, Consultation Detail | Prescription lifecycle for draft, signed, issued, cancelled, expired, and clinician-only actions. | Read-only status placeholder. | blocker | open |
| DEP-015 | UI-6/UI-7 | HerbalNest Home, Product Detail, Storefront Catalog | Herbal regulatory wording, allowed status labels, prohibited claim handling, and review state. | Neutral regulatory-status copy. | blocker | open |
| DEP-016 | UI-8 | Direct Messages, Report Content, Notifications Inbox | DMs contract for thread membership, blocking, reporting, attachments, rate limits, and notification routing. | DMs screen remains source-only. | blocker | open |
| DEP-017 | UI-3/UI-7/UI-8 | Content Detail, MedSphere Home, Creator Content Manager | Health content review states, disclaimer boundaries, clinician review flags, and takedown events. | Educational/discovery copy only. | blocker | open |
| DEP-018 | UI-6 | Wallet Overview, Payment Status, Transaction Detail, Checkout, Tips History | Financial flows for durable ledger, webhook idempotency, reconciliation, refunds, disputes, settlement, and ownership scopes. | Prisma mirrors exist for ledger/payment/webhook/reconciliation; pending/review status surfaces only. | blocker | open - Phase 1 partial |
| DEP-019 | UI-6 | Add Money / Payment Method, Payment Provider Choice, Checkout | Korapay/Paystack availability, provider status, retry, fallback, signatures, and neutral user-facing copy. | Korapay/Paystack canon and signature helpers exist; no final provider-availability claims. | degraded | open - Phase 1 partial |
| DEP-020 | UI-4 | Live Room Viewer, Live Reconnect, Live Room Host | Realtime auth refresh, socket reconnect, entitlement recheck, and video retry event shape. | Reconnect overlay state. | degraded | open |
| DEP-021 | UI-4 | Support Group Directory, Anonymous Support Thread, Support Moderator Queue | Runtime role claims for participant, moderator, operator, and admin views. | Participant-safe identity hiding; global auth/roles foundation exists. | blocker | open |
| DEP-022 | UI-5 | Replay Library, Replay Detail, Replay Processing, Replay Locked | Replay processing failure, retry, timeout, lock, worker credential, and notification contracts. | Local replay queue has transition/idempotency/dead-letter guards; BullMQ worker bootstrap validates payloads but does not mutate replay/media state. | degraded | open - Phase 1 partial |
| DEP-023 | UI-6 | Storefront Directory, Storefront Catalog, Product Detail | Storefront payment/product contract with explicit no-store-Tips enforcement across API and copy. | Backend rejects store/storefront Tips; store cards still omit Tipping controls. | degraded | open - Phase 1 partial |
| DEP-024 | UI-7 | Video Consultation Lobby, Video Consultation Session | Video consultation session metadata, consent, waiting room, disconnect, and completed-state contract. | Static appointment state. | blocker | open |

## Codex Handoff Queue

| Priority | Dependencies | Requested backend/contract capability | Affected screens | Blocking status |
| --- | --- | --- | --- | --- |
| P0 | DEP-004, DEP-011, DEP-012 | Final NextGen, parent/guardian, and parental consent policy and route entitlement shape on top of generic `ConsentGrant`/guardian primitives. | S019, S079, S078 | Blocks release |
| P0 | DEP-013 | Crisis destination, event contract, and safe fallback copy. | S071, S033-S036 | Blocks release |
| P0 | DEP-014, DEP-017 | Health content and prescription lifecycle boundaries. | S020, S026, S063-S066 | Blocks release |
| P0 | DEP-008, DEP-009, DEP-018 | Promote wallet/payment Prisma mirrors into durable source-of-truth flows with payout review, appeals, and reconciliation contracts. | S045-S053, S058-S059 | Blocks release |
| P0 | DEP-007, DEP-016, DEP-021 | Admin scopes, DMs safety, support anonymity, and audit logs. | S035, S037, S072-S074, S080 | Blocks release |
| P1 | DEP-001, DEP-010 | FYP ranking and healthcare directory metadata. | S010, S013-S016, S060-S062, S067-S068 | Degraded |
| P1 | DEP-002, DEP-020, DEP-022, DEP-024 | Live, replay, and consultation video metadata/reconnect contracts; replay local queue foundation and bounded BullMQ worker bootstrap have landed. | S027-S032, S038-S041, S064-S065 | Degraded |
| P1 | DEP-003, DEP-006 | Upload limits and notification routing; notification queue contract and placeholder worker validation exist but provider delivery is not production-wired. | S007, S011, S043-S044, S062, S069-S070 | Degraded |
| P1 | DEP-015, DEP-023 | Herbal regulatory wording and no-store-Tips enforcement; backend Tips guard landed, final commerce copy remains gated. | S021, S054-S056 | Degraded |
| P2 | DEP-005, DEP-019 | Deep-link fallback and Korapay/Paystack provider-state details; `/api` base alignment is implemented. | S012, S046-S048, S058 | Polish blocker |

## UI Fallback Rules

- Do not hardcode upload limits, review SLAs, payout thresholds, or crisis destinations until contracts are approved.
- Treat Phase 1 persistence mirrors as implementation evidence only; do not claim production durability until transactional source-of-truth, ownership, and provider/idempotency tests pass.
- Use `/api` as the canonical REST base; route constants stay relative to that base.
- Payment screens may name only Korapay and Paystack.
- Public monetization copy must use Tips/Tipping.
- Consent/PHI primitives do not approve sensitive copy. Health, crisis, NextGen, parent/guardian, prescription, direct-message, and herbal regulatory surfaces remain policy-pending until reviewer signoff is recorded in `docs/UI_RISK_REGISTER.md`.
