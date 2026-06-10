# LifeNest Engineering Dashboard

Last updated: 2026-06-09

## Sidebar Snapshot

Canonical workspace: `C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged`

Primary UI reference: `C:\Users\ayomc\Downloads\lifenest-ui.html`

Secondary UI/UX reference: `C:\Users\ayomc\Downloads\lifenest-uiux-system.html`

Current priority: visible local feature breadth, active UI alignment, accurate contracts/mobile route mirrors, runnable verification, and explicit production hardening gates. Production readiness is not claimed in this phase.

## Thread Status

| Thread | Area | Status | Progress | Landed Surface | Next Blocker |
| --- | --- | --- | ---: | --- | --- |
| A | Auth + Security | Thread hardening landed | 72% | Register/login, JWT signing, refresh rotation, OTP expiry, RBAC metadata, audit listing, and auth/security observability endpoints for rate-limit/signal visibility | Durable auth persistence and full policy tests |
| B | Realtime + Livestreams | Thread landed | 72% | Room/support controllers, Socket.IO gateways, support anonymity, explicit audio/stage requests, LiveKit tokens, replay hooks | Gateway persistence, access-policy tests, provider hardening |
| C | Payments + Wallets | Thread hardening landed | 70% | Korapay/Paystack surfaces, payment/wallet observability endpoints for webhook idempotency, wallet ledger, 40/60 tipping settlement, payout/ledger reconciliation shape | Provider callback tests, idempotency tests, ledger persistence |
| D | Consultations + Medical | Parent baseline landed | 61% | Booking lifecycle, medical discovery, professional/hospital/lab/pharmacy verification paths | Prisma-backed schedules, clinical audit trails |
| E | Storefronts + Commerce | Thread landed | 68% | Catalogs, products, inventory, followers, ratings, orders, no-store-Tips guard | Checkout persistence and inventory reconciliation |
| F | AI + Search | Local baseline partial | 50% | Approved-entity indexing, medicine recognition endpoint, safe triage surface | Search indexing jobs, model/provider boundaries |
| G | Mobile App | Runnable UI prototype active | 78% | Flutter manifest, district registry, design-system tokens, handrail shell, REST/socket clients, typed feature repositories, 80-route dispatcher, route previews, widget tests, and golden screenshots | Full router ownership decision and production backend wiring |
| H | Moderation + Trust | Thread landed | 58% | Moderation cases, severity states, support safety signals, AI moderation service | Queue-backed escalation and reviewer workflow |
| I | Infra + DevOps | Phase 1 worker bootstrap landed | 76% | Local Compose, nginx realtime routing, BullMQ topology/contracts, API/worker Docker targets, worker readiness, CI/local check wrappers | Docker/Compose execution in CI or a machine with Docker |
| J | Analytics + Recommendations | Thread landed | 64% | Analytics events, creator metrics, district feed/room/replay/trending ranking | Durable event ingestion and ranking tests |
| K | Production Hardening | Phase 1 source gate landed | 36% | `check:phase1`, `check:hardening`, public registration role lock, audit/security guard coverage, guarded search indexing, replay transition/idempotency guard, bounded BullMQ worker bootstrap, media upload policy, guarded media publication flow, route privacy and production hardening docs | Live provider/CDN validation, deployment evidence, and remaining operator drills |

## Canon Locks

- Districts: Vively, ThriveMen, NextGen, MedSphere, HerbalNest, FitCircle.
- Payment providers: Korapay and Paystack only.
- User monetization language: Tips/Tipping.
- Platform split: 40% platform, 60% creator.
- Support groups: anonymous by default, participant names hidden by default, audio/stage requests explicit.
- Stores: independent ratings/followers/catalogs/orders; stores cannot receive Tips.

## Recent Progress

- Extracted canonical repo into a git working tree and aligned docs around `LifeNestOmegaMerged`.
- Promoted `C:\Users\ayomc\Downloads\lifenest-ui.html` to the active primary UI reference while keeping product names, providers, and monetization language governed by canon.
- Added `packages/contracts` for shared enums, routes, websocket events, and DTOs.
- Replaced the tiny Prisma schema with a broad LifeNest schema covering auth, rooms, wallets, payments, medical, commerce, moderation, replay, analytics, and search.
- Replaced mock auth with in-memory register/login, JWT signing, refresh rotation, OTP expiry, RBAC metadata, audit logging, and rate-limit signal services.
- Added Nest route modules/controllers for users, rooms, support groups, LiveKit, replays, wallets, payments, consultations, medical discovery/verification, storefronts, search, moderation, analytics, AI, and recommendations.
- Added local Docker Compose with Postgres, Redis, OpenSearch, buildable API/worker image targets, nginx realtime routing, BullMQ topology, and CI canon scripts.
- Thread I added dependency-health and optional check wrappers so missing Docker, slow Flutter probes, and incomplete Node dependencies skip with clear local messages instead of noisy tool failures.
- Added source-only feature workflow smoke coverage for auth sessions, settlement bridges, room replays, support anonymity, recommendations, moderation guardrails, medical verification, and mobile repositories.
- Thread J aligned recommendations with analytics ranking inputs for deterministic district feed, room, replay, and trending outputs.
- Thread F/D added medical-owned approved search document composition plus local indexing/search helpers for professionals, hospitals, labs, and pharmacies without adding a search-to-medical module import.
- Added Flutter/Dart district registry, design tokens, bottom handrail navigation, REST client, websocket client, and provider-style mobile service layer.
- Thread G added typed mobile repositories for wallets, search, live rooms, support groups, and replays, with Dart route/event helpers aligned to `packages/contracts`.
- Thread A/C added bounded read-only observability endpoints for audit events, security rate-limit/signal state, payment webhook receipts/idempotency, and wallet ledger reconciliation.
- Parent Contracts/Mobile sync is aligning route/event/DTO mirrors for auth sessions, payments/webhooks, analytics/recommendations, realtime rooms/support, replays, and medical verification surfaces.
- Removed duplicate `_merged` backend service files.
- Added a runnable Flutter manifest, the 80-route lightweight dispatcher, reusable route previews, `/routes` screen map, fixed-size Flutter goldens, Claude screenshot sync, and a live browser preview capture.
- Added `docs/PRODUCTION_HARDENING.md`, `docs/ROUTE_PRIVACY_MATRIX.md`, `docs/MEDIA_STORAGE_HARDENING.md`, and `scripts/check-production-hardening.mjs`.
- Locked public registration to the normal `user` role, removed public role assignment from the shared register DTO, and guarded audit/security observability plus search indexing behind admin/moderator roles.
- Added local replay queue transition/idempotency guards, bounded BullMQ placeholder processors, worker readiness endpoints, and explicit media upload/transcoding policy placeholders with object storage env keys.

## Verification Status

| Check | Status | Notes |
| --- | --- | --- |
| `npm run check:canon` | Passed 2026-05-26 | Canon term scan plus local infra/workflow contract checks |
| `node scripts/verify-baseline.mjs` | Passed 2026-05-26 | API module, contract enum, Prisma model, wallet split, support anonymity, and mobile shell checks |
| `npm run check:smoke` | Passed 2026-05-26 | Source-only feature workflow invariants without importing Nest/Flutter dependencies |
| `npm run check:hardening` | Passed 2026-05-27 | Source hardening gate for public registration, sensitive guards, search caps, queue transitions, media policy, and route/deployment docs |
| `npm run check` | Passed 2026-05-29 | Includes hardening, Phase 1, Prisma readiness, screenshot sync, dependency, Compose, contracts, API, and Flutter checks; Docker skips clearly when local tooling is unavailable |
| `npm run check:mobile-ui` | Available 2026-05-29 | Flutter CLI version probes are advisory on Windows; analyzer/tests continue when package configuration exists, and strict mode still fails unavailable tooling |
| `npm run check:claude-screenshots` | Passed 2026-05-26 | Verifies 6 synced Flutter golden PNGs in `docs/claude/screenshots` |
| Optional checks | Not production gates | Dependency, Compose, contract, API, and Flutter wrappers report missing local tooling clearly |

## Blockers

- Persistence services are deterministic in-memory baselines; Prisma client wiring is the next hardening step and remains release-blocking.
- Broad HTTP ownership checks are not complete; audit/security and search indexing are guarded, but wallet/user/payment/verification/medical/notification surfaces still need current-user and role-scope enforcement.
- Mobile realtime now targets Socket.IO at `/socket.io/`; authenticated handshake, reconnect, and gateway parity tests remain.
- Media and worker runtime have Phase 1 queue/bootstrap scaffolding but no production domain processors.
- Provider integrations need callback/idempotency tests before any real-money or clinical workflow claims.
- Docker/Compose availability is environment-dependent; Compose validation now reports and skips when local tooling is absent.
- Flutter manifest work has landed; `check:mobile-ui` is available and now treats slow Windows version probes as advisory before running analyzer/tests. Remaining mobile blockers are full router ownership and production backend wiring.
- Root dependency installation may be incomplete in local worktrees; API/contract type checks report cleanly until dependencies are restored.

## Next Merge Checks

- `npm run check:canon`
- `node scripts/verify-baseline.mjs`
- `npm run check:smoke`
- `npm run check:hardening`
- `npm run check`
- `npm run check:mobile-ui` for the full Flutter analyzer/widget/golden gate
- `npm run check:contracts` once workspace dependencies are installed.
- Prisma schema validation once Prisma CLI is installed.
- API build with `tsc -p apps/api/tsconfig.json` is passing locally; Docker image build still needs Docker.
