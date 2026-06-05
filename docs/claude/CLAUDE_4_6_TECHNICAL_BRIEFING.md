# LifeNest Technical Intelligence Briefing for Claude Sonnet 4.6

Date: 2026-05-26  
Audit scope: `LifeNestOmegaMerged` inside `C:\Users\ayomc\Desktop\LifeNest`  
Purpose: prepare Claude Sonnet 4.6 to act as lead systems architect before major platform expansion.  
Non-goal: no feature implementation was performed for this audit.

## Executive Summary

### 2026-05-27 Phase 1 Foundation Update

This briefing began as a pre-implementation audit. Since then, Phase 1 foundations M1-M7 have advanced: Nest now serves HTTP under `/api`, global auth/roles/consent guards are registered, public registration is locked to normal `user`, JWTs carry session/device identifiers, auth/session/OTP/consent/PHI/payment mirror records are Prisma-backed, wallet/payment persistence mirrors and webhook receipt/reconciliation records exist, mobile REST and Socket.IO defaults align to `/api` and `/socket.io/`, and BullMQ queue contracts plus bounded placeholder workers now cover replay, media, push, and moderation queues. Docker API/worker targets, Compose build targets, Kubernetes probes, non-destructive Prisma readiness checks, and `check:phase1` have also landed.

Treat any older line below about missing `/api`, raw `/ws`, placeholder Compose API/worker commands, absent health endpoints, or completely unwired BullMQ as historical context rather than the current state. Remaining blockers are still real: local Prisma CLI/DATABASE_URL readiness, actual migration generation, durable transactional source-of-truth flows, full ownership/DTO redaction, real queue domain processors, object-storage signing, Docker/Compose execution, Flutter CLI timeout on this machine, and review-gated sensitive policies.

LifeNest is currently a broad monorepo prototype with a mature product map, a Flutter mobile UI scaffold, and a NestJS backend that exposes many intended domain boundaries. The architectural intent is strong: districts, rooms, support groups, creator monetization, medical verification, search, recommendations, analytics, moderation, and wallet/payment surfaces are all represented as separate modules.

The production substrate is not yet ready for expansion. Most backend services store state in memory, the Prisma schema is largely unused by runtime services, auth guards and role guards exist but are not applied, deployment containers use placeholder commands, and the mobile networking defaults do not match the backend runtime paths or WebSocket protocol. Treat the repo as a high-fidelity architecture and UX blueprint, not as a durable platform.

The safest expansion path is to stabilize platform foundations first: durable persistence, API contract enforcement, auth/authorization, queue workers, real-time protocol alignment, privacy/consent data boundaries, and operational deployment. After that, new systems such as NestReel, AI assistant, women's health, pregnancy tracking, blood donation, coin economy, and campaigns can be added as modular bounded contexts.

## Principal Findings

- The monorepo shape is valid and should be preserved: `apps/api`, `apps/mobile`, `apps/admin`, `packages/contracts`, `packages/design-system`, `docs`, and `infrastructure`.
- The API module layout is broad and useful, but most services use `Map` or array state. This blocks horizontal scaling and data durability.
- The Prisma schema defines a large platform database, but it has almost no Prisma relation fields or database foreign keys. Runtime services do not meaningfully use it.
- Auth/session architecture exists, including JWT, refresh tokens, OTP, rate limiting, audit, and roles, but it is in-memory and almost entirely unenforced at controller level.
- Mobile has a strong route registry, review-gate model, district design model, and reusable primitives. It is the most coherent part of the current system.
- Admin is a visual/static scaffold, not an operational console.
- Docker Compose provisions Postgres, Redis, and OpenSearch, but the API and worker containers are placeholders. Redis, BullMQ, and OpenSearch are not wired into the app runtime.
- Current mobile REST base URI is `http://localhost:3000/api`, and the Nest app now uses a global `/api` prefix. Mobile realtime defaults to Socket.IO at `/socket.io/`.
- The existing contracts package is valuable but not yet enforced across backend and mobile; mobile has a separate Dart copy of endpoint constants.
- Clinical, crisis, prescription, minor/parent, and regulatory flows are intentionally review-gated in mobile. Preserve this discipline.

## Repository Reality

The top-level folder contains multiple archives and a merged project folder. The active codebase is:

- `LifeNestOmegaMerged/apps/api`: NestJS API.
- `LifeNestOmegaMerged/apps/mobile`: Flutter mobile app.
- `LifeNestOmegaMerged/apps/admin`: Next.js admin scaffold.
- `LifeNestOmegaMerged/packages/contracts`: TypeScript route, DTO, enum, and WebSocket catalog.
- `LifeNestOmegaMerged/packages/design-system`: Flutter design-system package.
- `LifeNestOmegaMerged/infrastructure`: local nginx, Kubernetes, Terraform, BullMQ topology.
- `LifeNestOmegaMerged/docs`: UI, architecture, scaling, Claude handoff, and implementation docs.

Git status currently shows the entire merged project as untracked inside `LifeNestOmegaMerged`. Do not assume git history will reveal prior intent.

## 1. Current Architecture Overview

LifeNest is designed as a modular monolith with a planned evolution toward service extraction. Existing docs explicitly describe:

- Phase 1: NestJS monolith, Flutter mobile app, PostgreSQL, Redis, LiveKit livestreaming.
- Phase 2: queue processing, media workers, search indexing, notification service.
- Phase 3: microservices, CDN optimization, AI moderation, multi-region infrastructure.

The runtime code only partially reaches Phase 1. NestJS module boundaries exist, but infrastructure adapters and persistent repositories are largely missing.

Primary backend modules imported by `apps/api/src/app.module.ts`:

- `AuthModule`, `UsersModule`, `SecurityModule`, `AuditModule`
- `FeedsModule`, `DiscoveryModule`, `CommunityModule`
- `RoomsModule`, `SupportGroupsModule`, `ReplaysModule`, `LiveKitModule`
- `WalletModule`, `PaymentsModule`, `CreatorEconomyModule`, `SubscriptionsModule`, `StorefrontsModule`
- `ConsultationsModule`, `MedicalModule`, `VerificationModule`
- `AiModule`, `ModerationModule`, `SearchModule`, `RecommendationsModule`, `AnalyticsModule`
- `NotificationsModule`
- global `PrismaModule`

Architectural style:

- Controllers expose resource-oriented REST endpoints.
- Services own domain logic directly.
- DTO validation is inconsistent; the app has a global `ValidationPipe`, but many controllers accept `any` or raw body fields.
- No global API prefix is configured.
- No global auth guard is configured.
- WebSocket gateways use Nest Socket.IO gateway defaults.
- Domain services often seed deterministic sample data at startup.

## 2. Frontend Structure

### Mobile App

The mobile app is a Flutter app under `apps/mobile`. It is the main user-facing surface.

Key entry points:

- `apps/mobile/lib/main.dart`
- `apps/mobile/lib/navigation/app_shell.dart`
- `apps/mobile/lib/core/navigation/lifenest_route_registry.dart`
- `apps/mobile/lib/core/navigation/lifenest_route_dispatcher.dart`
- `apps/mobile/lib/core/widgets/lifenest_primitives.dart`
- `apps/mobile/lib/core/network/api_client.dart`
- `apps/mobile/lib/core/network/lifenest_websocket_client.dart`
- `apps/mobile/lib/core/providers/lifenest_providers.dart`

The route system is a central product map. It contains the S001-S080 screen family, root shell, aliases, review gates, canonical term metadata, deep-link fallback behavior, and route preview behavior. Existing Claude docs describe an 80-screen navigable prototype with scaffolded, source-only planned, and review-gated route outcomes.

Important UI route gates:

- `nextGen`
- `crisis`
- `clinical`
- `prescription`
- `parent`
- `regulatory`

Canonical UI/payment language enforced by route metadata and docs:

- `Korapay`
- `Paystack`
- `Tips`
- `Tipping`

Current scaffolded or partially scaffolded mobile surfaces include:

- App shell and home.
- Global search.
- Notifications.
- District homes for Vively, ThriveMen, FitCircle, with gated placeholders for sensitive districts.
- FYP/Reels static preview.
- Live rooms, support group directory, replay library.
- Creator profile and creator studio.
- Wallet, payouts, storefront directory/catalog.
- Analytics preview.
- Settings.

The app is mostly static/prototype UI with selected data repositories wired to API endpoints. It has strong route, state, empty/error/offline/locked, and review-gated placeholder patterns.

### Admin App

The admin app is a Next.js scaffold under `apps/admin`.

Current pages:

- `apps/admin/src/pages/index.tsx`
- `apps/admin/src/pages/auth/login.tsx`
- `apps/admin/src/pages/moderation/index.tsx`

Admin modules exist for finance, hospitals, moderation, reports, rooms, support, and verifications, but they are static classes or demo data. There is no working admin auth, no API client integration, no permission enforcement, and no shared design-system integration.

Conclusion: mobile is a real prototype shell; admin is a placeholder.

## 3. Backend Structure

The backend is a NestJS app under `apps/api`.

Runtime entry:

- `apps/api/src/main.ts`

Current bootstrap:

- `NestFactory.create(AppModule)`
- `app.enableCors({ origin: resolveCorsOrigins(), credentials: true })`
- global `ValidationPipe({ whitelist: true, transform: true })`
- `app.listen(3000)`

Runtime limitations:

- reads `PORT` with a `3000` fallback.
- global `/api` prefix is enabled.
- no request ID middleware.
- no structured logger.
- no exception filter.
- permissive global CORS.
- global auth, roles, and consent guards are registered.

Backend module pattern:

- Each major domain has a Nest module, controller, and service.
- Most services are in-memory and synchronous.
- Module names often reflect future bounded contexts accurately.
- Several folders exist but are not imported by `AppModule` or are stubs: `ai-recommendations`, `support-ai`, `media`, `streaming`, `transcoding`, `appointments`, `email`, `sms`, `push`, `storage`, `system-health`.

Backend should remain a modular monolith for the next phase, but each module needs a durable repository boundary before the platform expands.

## 4. Existing Database Schema

Schema file:

- `apps/api/src/database/prisma/schema.prisma`

Datasource:

- PostgreSQL.

Generator:

- Prisma Client JS.

Enums currently defined:

- `DistrictCode`
- `UserRole`
- `VerificationStatus`
- `VerificationSubjectType`
- `PaymentProvider`
- `PaymentStatus`
- `RoomType`
- `RoomMode`
- `RoomStatus`
- `StageRequestType`
- `StageRequestStatus`
- `LedgerEntryType`
- `LedgerDirection`
- `TipRecipientType`
- `SubscriptionTargetType`
- `ConsultationStatus`
- `MedicalEntityType`
- `StoreRatingType`
- `OrderStatus`
- `ModerationSeverity`
- `ModerationStatus`

Models currently defined:

- Identity/session: `User`, `RefreshToken`, `OtpChallenge`, `DeviceSession`
- Creator/live: `CreatorProfile`, `Room`, `SupportParticipant`, `SupportThreadMessage`, `StageRequest`
- Money: `Wallet`, `LedgerEntry`, `Tip`, `PaymentTransaction`, `Payout`, `Subscription`
- Content/replay: `ReplayAsset`, `ReplayCourse`
- Care/medical: `Consultation`, `Prescription`, `MedicalTest`, `MedicalEntity`, `VerificationRequest`
- Commerce: `Storefront`, `Product`, `StoreFollower`, `StoreRating`, `Order`, `OrderItem`
- Trust/data: `ModerationCase`, `AnalyticsEvent`, `SearchDocument`, `AuditLog`

Critical schema limitation:

- The schema is mostly flat ID fields. It does not define meaningful Prisma `@relation` fields or database-level foreign key relationships between models.
- Many fields such as `userId`, `roomId`, `walletId`, `storefrontId`, and `creatorId` are plain strings with indexes but no referential integrity.
- This means data can become orphaned or inconsistent unless application code enforces relationships perfectly.

Critical runtime mismatch:

- Prisma enums use uppercase values such as `USER`, `CREATOR`, `VIVELY`, and `PENDING`.
- Runtime services and contracts use lowercase values such as `user`, `creator`, `vively`, and `pending`.
- Services mostly do not use Prisma yet, so this mismatch is currently hidden. It will surface immediately once persistence is wired.

Database readiness verdict:

- Useful as a starting inventory.
- Not safe as the production schema for expansion without relation design, migrations, enum normalization, PHI boundaries, and transactional ledger constraints.

## 5. Existing Auth/Session Architecture

Auth module files:

- `apps/api/src/modules/auth/auth.service.ts`
- `apps/api/src/modules/auth/auth.controller.ts`
- `apps/api/src/modules/auth/jwt.strategy.ts`
- `apps/api/src/modules/auth/guards/jwt-auth.guard.ts`
- `apps/api/src/modules/auth/guards/roles.guard.ts`
- `apps/api/src/common/auth/roles.ts`

Implemented concepts:

- Register.
- Login.
- Password hashing with bcrypt.
- JWT access token.
- Opaque refresh token.
- Refresh-token hash storage.
- Logout.
- List/revoke user sessions.
- OTP request and verify.
- Login rate limiting via `SecurityService`.
- Audit logging via `AuditService`.

Current storage:

- users: in-memory `Map`
- refresh sessions: in-memory `Map`
- OTP challenges: in-memory `Map`
- audit events: in-memory array
- rate limit buckets and suspicious signals: in-memory `Map`

JWT payload currently includes:

- `sub`
- `email`
- `role`
- `verified`

JWT strategy can read `sid` and `did`, but issued tokens do not include them.

Security limitations:

- `JWT_SECRET` is required before serving authenticated API traffic.
- Refresh rotation revokes the old session and persists `rotatedTo`.
- Session management endpoints require the current user or admin/moderator privileges.
- Global auth, roles, and consent guards are applied by default.
- Prisma runtime enum values are lowercase.
- Audit/security/search observability is role-restricted; remaining business ownership reviews are tracked in the route privacy matrix.

Auth readiness verdict:

- Good conceptual skeleton.
- Not safe for production or regulated health workflows until persistence and guards are applied.

## 6. Existing Design System

Design-system package:

- `packages/design-system`

Mobile local UI primitives:

- `apps/mobile/lib/core/widgets/lifenest_primitives.dart`
- `apps/mobile/lib/design/design_tokens.dart`
- `apps/mobile/lib/core/config/lifenest_district_theme.dart`
- `apps/mobile/lib/core/config/lifenest_ui_config.dart`
- `apps/mobile/lib/core/config/lifenest_breakpoints.dart`

Core design concepts:

- District token system:
  - Vively
  - ThriveMen
  - NextGen
  - MedSphere
  - HerbalNest
  - FitCircle
- Material 3 theme.
- DMSans font family.
- District-specific palettes, route segments, summaries, and labels.
- Reusable cards, buttons, status badges, verified badges, stat cards, skeletons, state panels, request-state controls, offline banner.
- Breakpoints for compact, medium, and expanded layouts.
- Accessibility-oriented semantics labels in newer widgets.
- Reduced-motion support in skeleton loading.

Design system risks:

- There are duplicated token definitions in `packages/design-system` and `apps/mobile/lib/design/design_tokens.dart`.
- The older package `LifeNestCard` uses 28px radius, while newer app primitives use 8px radius. The newer primitives are more consistent with current UI direction.
- Admin does not use the shared design system.
- Several UI shells are static and hardcoded rather than data-driven.

Patterns to preserve:

- District registry as the source of cross-product segmentation.
- Review-gated placeholders for clinical, crisis, prescription, parent/guardian, NextGen, and regulatory surfaces.
- State panels for empty/error/offline/locked.
- Canonical payment/tipping language.
- 8px radius app primitives in current mobile surfaces.

## 7. Existing APIs and Services

API route catalog:

- `packages/contracts/src/routes.ts`
- `apps/mobile/lib/core/network/lifenest_api_contracts.dart`

Major REST surfaces:

- `/auth`
- `/users`
- `/security`
- `/audit`
- `/feed`
- `/discovery`
- `/community`
- `/rooms`
- `/support-groups`
- `/replays`
- `/livekit`
- `/ai`
- `/wallets`
- `/payments`
- `/consultations`
- `/creator-economy`
- `/subscriptions`
- `/medical`
- `/verification`
- `/storefronts`
- `/search`
- `/recommendations`
- `/moderation`
- `/analytics`
- `/notifications`

Key service patterns:

- Feed service: static item array and district list.
- Rooms service: in-memory live rooms, participants, stage requests, thread messages, reactions, and recording lifecycle.
- Support group service: in-memory anonymous/thread-only groups.
- Replay service: in-memory replay records and static queue abstraction.
- LiveKit token service: returns fake token strings, not real signed LiveKit tokens.
- Wallet service: in-memory ledger with hash chaining, balances, settlements, and payouts.
- Payment service: in-memory transactions and webhook receipts, provider abstractions for Paystack and Korapay.
- Creator economy service: in-memory event ledger and 40/60 split metrics.
- Subscriptions service: in-memory subscription records and access checks.
- Storefront service: in-memory storefront/product/cart/order/ratings/followers/inventory/logistics.
- Consultation service: in-memory bookings, prescriptions, lab orders, status transitions, availability checks.
- Medical directory services: in-memory professionals, hospitals, labs, and pharmacy verifications.
- Search service: in-memory approved document index with text, semantic keyword, geo, verified/rating ranking.
- Analytics service: in-memory analytics event stream, reports, retention, creator insights, and recommendation inputs.
- Recommendation service: deterministic ranking on baseline candidates plus analytics-derived signals.
- Moderation service: rule-based safety, medical misinformation, support anonymity, and medical output guardrails.
- AI services: heuristic medicine recognition and safety/moderation checks.
- Notifications service: in-memory notification queue/status lifecycle.

Reusable API concepts:

- Approval-before-indexing for search.
- Analytics-to-recommendations separation.
- Hash-chain ledger concept.
- Creator-owned stage and explicit stage request lifecycle.
- Support participant name hiding.
- Canonical payment providers and 40/60 split.
- Medical verification state transitions.

Critical API gap:

- There is no durable repository abstraction. Controllers call in-memory services directly.

## 8. Existing Monetization/Payment Systems

Payment providers:

- Korapay.
- Paystack.

Canonical monetization language:

- Tips.
- Tipping.

Core invariant:

- Platform receives 40%.
- Creator or recipient receives 60%.

Systems involved:

- `WalletService`
- `PaymentService`
- `CreatorEconomyService`
- `SubscriptionService`
- `StorefrontService`
- route metadata and UI config

Wallet capabilities:

- available, pending, held balances.
- credits and debits.
- immutable-style hash-chained ledger entries.
- ledger integrity verification.
- ledger reconciliation.
- settlements.
- subscription settlement.
- room-rental settlement.
- payout request and transitions.

Payment capabilities:

- initialize payment intent.
- provider checkout URL placeholder.
- webhook receipt idempotency.
- provider signature verification logic.
- split preview.
- reconciliation report.
- wallet settlement if payment purpose and recipient metadata are present.

Major monetization risks:

- Services use JavaScript `number` for money. Prisma uses Decimal, but runtime does not.
- Payment and wallet state are in memory.
- Webhooks are accepted without signature if provider secret is not configured.
- HMAC verification is based on parsed body/payload shape, not guaranteed raw request body.
- No transactional database ledger.
- No double-entry accounting table.
- No payout KYC/compliance state.
- No role enforcement on wallet/payment endpoints.
- Storefront direct-payment rule is conceptual, but implementation still needs a real settlement model.

Coin economy guidance:

- Do not reuse the NGN wallet ledger for virtual coins.
- Add a separate virtual-currency bounded context with its own immutable ledger, fraud controls, earn/burn rules, idempotency, and legal redeemability rules.
- Reuse hash-chain and reconciliation ideas, not the same tables blindly.

## 9. Existing Role/Permission Systems

Runtime roles:

- `user`
- `creator`
- `doctor`
- `pharmacist`
- `hospital`
- `laboratory`
- `moderator`
- `admin`

Prisma roles:

- `USER`
- `CREATOR`
- `DOCTOR`
- `PHARMACIST`
- `HOSPITAL`
- `LABORATORY`
- `MODERATOR`
- `ADMIN`

Role infrastructure:

- `AUTH_ROLES`
- `PRIVILEGED_AUTH_ROLES`
- `SECURITY_ADMIN_ROLES`
- `hasAnyRole`
- `hasEveryRole`
- `@Roles` decorator.
- `RolesGuard`.
- `JwtAuthGuard`.

Current enforcement:

- Effectively absent. Search found guard declarations, but controllers do not use `@UseGuards`.

Role model concerns:

- Organization-like actors such as hospital and laboratory are modeled as user roles rather than first-class organizations with memberships.
- No permission matrix exists.
- No resource ownership enforcement exists.
- No admin operator separation exists.
- No consent/guardian authorization model exists.
- No clinician-patient authorization model exists.

Before expansion, define:

- user identity.
- professional credential profile.
- organization account.
- organization membership.
- role assignment.
- permission.
- resource ownership.
- consent grant.
- guardian relationship.
- clinician-patient care relationship.

## 10. Existing Deployment Architecture

Local Compose:

- `postgres`: Postgres 16.
- `redis`: Redis 7.
- `opensearch`: OpenSearch 2.15.
- `api`: Node 20 placeholder HTTP server.
- `worker`: Node 20 placeholder interval process.
- `nginx`: reverse proxy.

Important Compose constraint:

- `api` does not run `npm install`, Prisma, or NestJS. It returns `{ service: 'lifenest-api', mode: 'placeholder', path: req.url }`.
- `worker` does not run BullMQ workers.

Nginx:

- proxies `/socket.io/`, `/rooms`, `/presence`, `/support`, `/realtime`, `/api/`, and `/` to `api:3000`.
- does not strip `/api`, so a backend without `/api` prefix will receive `/api/...`.

Kubernetes:

- `infrastructure/kubernetes/api-deployment.yaml` defines a simple deployment with 3 replicas and container port 3000.
- No service, ingress, probes, config, secrets, autoscaling, worker deployment, or migration job are present.

Terraform:

- `infrastructure/terraform/main.tf` only declares AWS provider `eu-west-1` and an S3 bucket named `lifenest-replays`.

BullMQ topology:

- `infrastructure/bullmq/topology.yml` defines intended queues:
  - `replay-processing`
  - `media-transcoding`
  - `push-notifications`
  - `moderation-events`
- The actual replay queue implementation is an in-memory static `Map`, not BullMQ.

Deployment readiness verdict:

- Infrastructure documents intended topology.
- Runtime deployment is placeholder-only.
- Production expansion requires real build images, env/secrets, migrations, worker processes, object storage, CDN, logging, metrics, health checks, and queue adapters.

## 11. Reusable Infrastructure

Preserve and harden these:

- Modular NestJS bounded contexts.
- `packages/contracts` as the intended API/DTO/event source.
- Flutter route registry and review-gate metadata.
- District registry and district palettes.
- `LifeNestProvider<T>` service locator as a small prototype pattern, or replace with a formal state manager only when production state complexity requires it.
- API client and repository DTO mapping pattern.
- Empty/error/offline/locked state panels.
- Wallet hash-chain integrity concept.
- Payment provider abstraction.
- Search indexing policy: approved, verified, moderation-safe only.
- Analytics event taxonomy and derived recommendation inputs.
- Recommendation ranking explanation signals.
- Moderation rule taxonomy and medical output guardrails.
- Verification status-transition concepts.
- Support group anonymity and thread-only privacy defaults.
- Room stage request lifecycle and creator-owned stage semantics.
- BullMQ topology document as intended worker map.

## 12. Technical Debt Risks

Highest-risk debt:

- In-memory state across almost all backend services.
- Prisma schema unused by services.
- No database relations or foreign keys.
- No enforced auth or role guards.
- Mobile/backend REST path mismatch.
- Mobile/backend real-time protocol mismatch.
- Placeholder deployment hides real API behavior.
- Duplicate contracts between TypeScript package and Dart source.
- Duplicate design tokens.
- Currency handled with floating `number`.
- Payment webhook signature can be optional in unsafe environments.
- Public admin/security/audit/moderation/payment endpoints.
- No PHI/PII segregation.
- No persistent audit logs.
- No idempotent command model beyond payment webhook receipts.
- No migrations/seed pipeline observed.
- No test evidence for backend persistence, auth, authorization, or integration flows.

Medium-risk debt:

- Many controller bodies accept `any`.
- Hardcoded sample IDs and timestamps.
- No pagination on many list endpoints.
- No rate limiting outside auth login flow.
- No ownership checks on room, wallet, medical, consultation, or storefront actions.
- No OpenSearch adapter despite OpenSearch in Compose.
- No Redis adapter for WebSockets despite scaling docs.
- No real LiveKit token generation.
- No object storage upload pipeline.
- Admin inline styles and static data.
- Some modules/folders are stale or not imported.

## 13. Scalability Concerns

Horizontal scaling blockers:

- In-memory state means each API replica has different users, rooms, wallets, payments, search index, analytics, and moderation cases.
- WebSocket gateways do not use Redis adapter or real room fanout.
- Replay queue is process-local.
- Notification queue is process-local.
- Analytics aggregation is request-time over in-memory arrays.
- Recommendation scoring is request-time and not backed by a feature store.

Data growth blockers:

- No pagination or cursor policy across core endpoints.
- No database relation strategy.
- No archival or retention policy.
- Search index is memory-backed.
- Audit/event logs are capped or in-memory.
- Replay/media storage is not actually implemented.

Operational scaling blockers:

- No migrations.
- No zero-downtime deployment pattern.
- No observability baseline.
- No health/readiness/liveness endpoints in Nest app.
- Compose health check probes `/healthz`, but the real Nest app does not define it.
- K8s manifest does not include probes, secrets, resources, services, or ingress.

## 14. Recommended Integration Boundaries for New Systems

### NestReel Swipe-Based Health Media Feed

Existing anchors:

- Mobile `FypReelsShell`.
- `/feed`, `/recommendations`, `/analytics`, `/moderation`, `/replays`.
- Media/transcoding/replay queue concepts.

Recommended boundary:

- Add a new `reels` or `media-feed` bounded context.
- Store short-form media separately from live-room replays.
- Use recommendation service for ranking, analytics for events, moderation for pre-publish review, and search for discoverability.

Blockers:

- Need durable media tables, object storage, CDN URLs, transcoding workers, moderation states, feed pagination, and real swipe analytics.
- Do not overload current `FeedService` static items.

### AI Health Assistant

Existing anchors:

- `AiModule`.
- `AiModerationService`.
- `ModerationService.guardMedicalOutput`.
- Audit and security modules.

Recommended boundary:

- Add `assistant` as a clinical-safety bounded context with conversation sessions, message logs, prompt/tool provenance, user consent, safety classification, escalation, and disclaimers.
- Route every answer through medical output guardrails.

Blockers:

- No PHI storage boundary.
- No consent model.
- No persisted moderation/audit.
- No clinician escalation workflow.

### Personalized Onboarding Engine

Existing anchors:

- `UserService` onboarding profile.
- District registry.
- Mobile route gates and district picker placeholders.

Recommended boundary:

- Add durable onboarding profile, preferences, consent grants, goal history, and rules engine.
- Store only derived recommendation features where possible.

Blockers:

- Current onboarding is in-memory.
- No privacy/consent persistence.
- No user auth enforcement.

### Women's Health Tracking

Existing anchors:

- Vively district.
- Route review-gate philosophy.
- Analytics/recommendation signals.

Recommended boundary:

- Add `vively-tracking` or `health-records` module with encrypted sensitive records and strict access controls.
- Keep cycle, symptom, medication, fertility, and wellness records outside generic user profile tables.

Blockers:

- No PHI encryption, retention, consent, sharing, or audit controls.
- No clinical policy layer.

### Pregnancy Tracking

Existing anchors:

- Vively district.
- Consultations, notifications, recommendations.

Recommended boundary:

- Pregnancy profile and milestone tracking should be a separate private health-record subtype.
- Recommendations should receive minimal derived signals, not raw sensitive data.

Blockers:

- Need privacy, risk escalation, clinician sharing, and region-specific medical content review.

### Blood Donation Infrastructure

Existing anchors:

- Hospitals/labs/medical directories.
- Search geo-ranking.
- Notifications.
- Campaign concepts can use analytics.

Recommended boundary:

- Add `blood-donation` module with donors, blood type, eligibility, donation centers, hospital requests, matching, appointments, campaign drives, and consent.

Blockers:

- No donor eligibility data model.
- No geospatial persistence.
- No medical-center relationship model.
- No consent or safety workflow.

### Recommendation Engine

Existing anchors:

- `RecommendationService`.
- `AnalyticsService`.
- Search indexing policy.

Recommended boundary:

- Preserve explainable ranking signals.
- Move feature generation to durable event pipeline and feature store.
- Add safety filters, district constraints, diversity, freshness, exploration, and explainability.

Blockers:

- Current ranking is in-memory and request-time.
- No long-term analytics store.
- No cold-start strategy beyond hardcoded candidates.

### Coin Economy

Existing anchors:

- Wallet ledger hash-chain concept.
- Creator economy events.
- Analytics.

Recommended boundary:

- Add a separate virtual coin ledger, not the NGN wallet.
- Define earn, burn, grant, reversal, fraud hold, and expiry flows.

Blockers:

- Money ledger is in-memory and uses `number`.
- Legal/tax/redeemability rules are undefined.

### Health Creator Ecosystem

Existing anchors:

- Creator profile schema.
- Creator economy.
- Rooms, replays, subscriptions, wallet, analytics, verification, moderation.

Recommended boundary:

- Add creator content CMS, credential display, content moderation, payout compliance, audience analytics, and creator trust score.

Blockers:

- Creator profiles not persisted at runtime.
- No content table for standalone media.
- No creator role enforcement.

### Awareness Campaign Engine

Existing anchors:

- Notifications.
- Feed.
- Analytics.
- Search.
- Moderation.
- District model.

Recommended boundary:

- Add `campaigns` module with campaign definitions, target segments, locale variants, approval workflow, content placements, notification fanout, and reporting.

Blockers:

- No segmentation store.
- No localization.
- No approval workflow persistence.
- Notification queue is in-memory.

### Globalization and Localization

Existing anchors:

- AI moderation language terms include English, Nigerian Pidgin, Yoruba, Igbo, Hausa.
- District labels are centralized.

Recommended boundary:

- Add i18n keys to Flutter, locale negotiation, translated content fields, locale-aware moderation, units, timezone, currency, and regulatory region configuration.

Blockers:

- UI strings are hardcoded in English.
- Backend content has no locale fields.
- No translation workflow.

### Medical Upload Analysis

Existing anchors:

- Medicine recognition heuristic service.
- Media/storage/transcoding placeholders.
- Moderation and AI guardrails.

Recommended boundary:

- Add `medical-uploads` module with upload records, object storage, OCR/vision job lifecycle, result provenance, human review, consent, expiry, and PHI audit.

Blockers:

- No upload storage implementation.
- No queue workers.
- No PHI security model.
- Current medicine recognition does not process actual images.

### Moderation and Trust Systems

Existing anchors:

- `ModerationService`.
- `AiModerationService`.
- `VerificationService`.
- Security and audit modules.
- Admin moderation scaffold.

Recommended boundary:

- Add persistent trust platform: reports, cases, policy versions, signals, assignments, SLAs, appeals, enforcement actions, and audit log.

Blockers:

- Cases are in-memory.
- Report ingestion is not fully exposed.
- No moderator auth.
- No admin workflow integration.

## 15. Areas Requiring Refactor Before Expansion

Refactor before building regulated or money-bearing features:

- Introduce a repository layer per backend domain.
- Wire Prisma persistence for auth, users, sessions, rooms, wallet, payments, moderation, verification, and analytics.
- Normalize enum casing across Prisma, TypeScript contracts, Dart contracts, and runtime services.
- Add database relations and foreign keys.
- Add migrations and seed strategy.
- Add a global auth guard and explicit public-route metadata.
- Apply role/permission guards to admin, wallet, payment, medical, moderation, verification, security, audit, and creator endpoints.
- Split users, professionals, organizations, memberships, and credentials.
- Add consent, guardian, clinician-patient, and data-sharing models.
- Align mobile REST base URI with backend prefix decision.
- Align mobile real-time client with Socket.IO or change backend to raw WebSocket intentionally.
- Replace in-memory queues with BullMQ.
- Replace in-memory search with OpenSearch adapter.
- Replace fake LiveKit token generation with signed tokens.
- Add durable object storage for media/uploads/replays.
- Add money-safe decimals and transactional ledger writes.
- Add raw-body webhook verification.
- Add health, readiness, and metrics endpoints.

## 16. Existing Patterns Claude Should Preserve

Preserve these patterns unless a stronger product decision is made:

- District-first product segmentation.
- Review-gated placeholders for sensitive flows.
- Explicit canonical terms for payment and tipping.
- Modular NestJS domain folders.
- REST route catalog in `packages/contracts`.
- WebSocket event catalog with canonical and legacy event names.
- Explanation-rich recommendation ranking.
- Analytics as the source of recommendation signals.
- Search approval policy requiring approved, verified, moderation-safe documents.
- Creator owns stage in live rooms.
- Support groups hide real participant names by default.
- Stores do not receive Tips/Tipping controls.
- 40/60 platform/creator split.
- Wallet ledger integrity checks.
- Empty/error/offline/locked UI states.
- Mobile route catalog and deep-link fallback.

## 17. Areas Safe for Modular Expansion

Safe if dependencies are respected:

- Add new mobile routes behind the route registry and review gates.
- Add backend modules for new bounded contexts without modifying unrelated services.
- Extend `packages/contracts` with new DTOs/routes/events before implementing clients.
- Extend analytics event taxonomy.
- Add recommendation candidate types after analytics and moderation filters exist.
- Add search document types once OpenSearch/persistence adapter exists.
- Add admin screens after auth and API client foundations exist.
- Add queue workers behind BullMQ topology.
- Add campaign/notification features after persistent notification queue exists.

Not safe yet:

- Storing sensitive health tracking data in generic user profile fields.
- Mixing coins into the NGN wallet.
- Using current in-memory wallet/payment services for real money.
- Opening review-gated clinical/crisis/minor/prescription/regulatory routes as real product flows.
- Scaling API replicas while state remains in memory.

## 18. Performance Concerns

Current performance risks:

- In-memory arrays and maps are fine for prototypes but will fail with large data and multiple replicas.
- Analytics reports and recommendation inputs are computed synchronously over in-memory events.
- Search ranking is in-process and does not use OpenSearch.
- No pagination/cursor standards across many endpoints.
- No caching policy.
- No CDN/media serving strategy.
- No object storage signed URL strategy.
- WebSocket gateways do not actually fan out to rooms or use Redis.
- No backpressure or retry strategy for media, notifications, or moderation jobs.
- Flutter static shells are acceptable, but production feed/reels need virtualization, prefetching, media caching, caption loading, and reduced-motion behavior.

Performance direction:

- Use Postgres for source of truth.
- Use Redis for rate limits, sessions where appropriate, caches, and Socket.IO adapter.
- Use BullMQ for async workflows.
- Use OpenSearch for search.
- Use object storage plus CDN for media.
- Use materialized aggregates or feature store for analytics/recommendations.

## 19. Security/Privacy Considerations

Immediate security issues:

- Public endpoints across sensitive modules.
- Global auth guard is active.
- Role enforcement is active through metadata guards.
- Wallet owner checks are active; additional business ownership checks remain tracked.
- In-memory audit and security signals.
- CORS is restricted by `CORS_ORIGINS` / `ALLOWED_ORIGINS`.
- JWT fallback secret removed.
- Paystack/Korapay webhook signatures return 403 when configured secrets reject the payload.
- Payment webhooks keep raw request bodies available for signature verification.
- PHI encryption boundary is present through the privacy module.
- Consent records are Prisma-backed.
- No retention/deletion policy.
- No file upload malware scanning or content-type enforcement.
- No admin session model.

Health/privacy requirements before expansion:

- Data classification: public content, account PII, PHI, payment data, child/minor data, professional credential data.
- Encryption at rest for sensitive records.
- Field-level privacy controls for women's health, pregnancy, medical upload, AI assistant, and donation data.
- Persistent audit logs for all sensitive reads and writes.
- Consent grant and revocation.
- Guardian consent and minor safety model.
- Clinician-patient access control.
- Moderator/admin action audit.
- Regional policy configuration for medical claims, prescriptions, herbal products, blood donation, and AI advice.
- Human escalation for crisis and high-risk medical content.

## 20. Suggested Architectural Direction

Recommended next architecture stage: production-ready modular monolith.

Do not extract microservices yet. First build stable internal boundaries:

1. Contract source of truth
   - Make `packages/contracts` authoritative.
   - Generate or validate backend and Dart clients from contracts.
   - Add contract tests for route/path parity.

2. Persistence foundation
   - Add Prisma migrations.
   - Normalize enum casing.
   - Add relation fields and foreign keys.
   - Add repository classes per module.
   - Move auth, wallet, payments, rooms, moderation, verification, analytics, and search documents to Postgres.

3. Security foundation
   - Add global auth guard.
   - Add public-route decorator.
   - Add role and permission matrix.
   - Add ownership checks.
   - Add persistent audit logs.
   - Add consent/guardian/clinician relationship models.

4. Runtime foundation
   - Replace placeholder Docker API/worker commands with real builds.
   - Add health/readiness endpoints.
   - Add Redis-backed rate limits and WebSocket adapter.
   - Add BullMQ workers.
   - Add OpenSearch adapter.
   - Add object storage adapter.

5. Product platform modules
   - NestReel as media-feed module.
   - AI assistant as assistant module with safety and audit boundary.
   - Women's health and pregnancy under private health-records boundary.
   - Blood donation under a donation module using medical directory and campaigns.
   - Campaign engine as targeting plus content approval plus notifications.
   - Coin economy as virtual-ledger module.
   - Trust platform as persistent moderation, verification, report, and enforcement domain.

6. Service extraction later
   - Extract only after durable module boundaries exist and load justifies it.
   - Likely first extractions: media/replay workers, notifications, search, recommendations/analytics, trust/moderation, wallet/payments.

## Claude Operating Instructions

When making future architecture decisions in this repo:

- Treat current backend service code as prototype logic unless it is backed by Prisma or another durable adapter.
- Preserve the product vocabulary and route-gating discipline.
- Do not unlock sensitive clinical, crisis, prescription, minor, or regulatory flows without policy approval.
- Do not add regulated health records to generic `User` or onboarding objects.
- Do not mix real-money wallet accounting and virtual coins.
- Do not assume Compose runs the real API.
- Do not assume mobile networking works against the current Nest runtime without path/protocol alignment.
- Prefer adding bounded modules and repository interfaces before feature logic.
- Keep the mobile route registry as the source of UI surface truth.
- Use contracts first for any new API, DTO, or WebSocket event.

## Expansion Fit Matrix

| New system | Existing anchor | Recommended boundary | Required foundation first |
| --- | --- | --- | --- |
| NestReel | `FypReelsShell`, feed, replays, analytics, recommendations, moderation | `reels` or `media-feed` module | media storage, transcoding queue, pagination, moderation, analytics events |
| AI health assistant | AI and moderation services | `assistant` module | PHI boundary, consent, audit, model safety, escalation |
| Personalized onboarding | `UserService`, district registry | `onboarding` profile and rules engine | persistence, consent, auth |
| Women's health | Vively district | private `health-records` subtype | encryption, consent, retention, access control |
| Pregnancy tracking | Vively, notifications, recommendations | pregnancy profile under health records | clinical review, privacy, derived signals |
| Blood donation | hospitals/labs/search/notifications | `blood-donation` module | donor eligibility, geospatial storage, consent |
| Recommendation engine | recommendations plus analytics | feature store plus ranking service | durable events, safety filters, batch jobs |
| Coin economy | wallet hash-chain idea | separate virtual ledger | accounting model, fraud rules, legal rules |
| Health creator ecosystem | creator economy, rooms, replays, subscriptions | creator platform and content CMS | creator persistence, moderation, payouts |
| Awareness campaigns | notifications, feed, analytics | `campaigns` module | segmentation, localization, approval workflow |
| Globalization/localization | district labels, AI language terms | i18n and region policy layer | UI keys, locale fields, translation workflow |
| Medical upload analysis | medicine recognition, media placeholders | `medical-uploads` module | storage, OCR/vision queue, PHI controls |
| Moderation/trust | moderation, verification, security, audit | persistent trust platform | auth, cases, reports, policy versions, admin console |

## Final Architectural Verdict

LifeNest has the right conceptual shape for expansion, but not the right substrate yet. The next engineering objective should be to turn the current prototype monolith into a production modular monolith with durable state, enforceable contracts, authorization, queue workers, search infrastructure, and privacy boundaries. Once that is done, the requested expansion systems can integrate cleanly without collapsing into a single ungoverned health-content app.
