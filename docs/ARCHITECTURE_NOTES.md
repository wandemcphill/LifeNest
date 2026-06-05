# LifeNest Architecture Notes

## Repository Policy

`LifeNestOmegaMerged` is the canonical monorepo. Other phase archives are reference overlays and should be mined deliberately, not copied wholesale.

Active visual references:

- Primary active UI reference: `C:\Users\ayomc\Downloads\lifenest-ui.html`
- Secondary: `C:\Users\ayomc\Downloads\lifenest-uiux-system.html`

Downloaded HTML files are design references only. Contracts, district names, payment providers, support privacy, and tipping language stay governed by the canonical repo.

## Source Of Truth

- Public routes, enums, websocket event names, and shared DTOs live in `packages/contracts`.
- Mobile route mirrors should track `packages/contracts`; the parent thread owns the current synchronization pass.
- Prisma lives at `apps/api/src/database/prisma/schema.prisma`.
- Flutter/Dart district metadata should mirror the same six canonical districts.
- Wallet ledger entries are append-only by service policy; no update or delete workflow should mutate settled ledger rows.
- Local verification starts with `npm run check:canon` and `node scripts/verify-baseline.mjs`.

## Current Architecture State

- API breadth is in place across auth, security, audit, users, rooms, support groups, LiveKit, replays, wallets, payments, consultations, medical, verification, storefronts, search, AI, moderation, analytics, and recommendations.
- Auth/security/payments/wallet observability endpoints now expose bounded read-only visibility for audit events, rate-limit/signal state, webhook receipts/idempotency, ledger, payout, and reconciliation state.
- Contracts define shared enums, REST route helpers, websocket events, and DTOs used by backend and mobile-facing code; parent-owned mobile mirrors are being synchronized against those routes.
- Prisma schema coverage is broad, but many services still use deterministic in-memory baselines until durable persistence wiring lands.
- Mobile has design tokens, district registry, handrail navigation, REST/socket clients, and typed repositories for wallet, search, live rooms, support groups, and replays.
- Infra has local Compose, nginx websocket routing, BullMQ topology, and local CI wrappers, but installed tooling still determines which optional checks can run.

## Module Boundaries

- Auth/security owns identities, JWT, refresh sessions, OTP, RBAC, device sessions, rate limits, audit signals, and bounded observability reads for those states.
- Rooms/realtime owns room lifecycle, presence, support anonymity, stage requests, LiveKit token boundaries, and replay job events.
- Payments/wallet owns Korapay/Paystack orchestration, settlement, ledger, payouts, subscriptions, reconciliation, and bounded observability reads for webhook and wallet state.
- Consultations/medical owns provider availability, bookings, prescriptions, tests, and healthcare entity verification.
- Verification owns professional, hospital, lab, pharmacy, and storefront trust flows that gate discovery and commerce surfaces.
- Storefronts/commerce owns products, inventory, followers, ratings, orders, and checkout.
- Moderation/trust owns support safety, medical misinformation flags, crisis escalation, reports, and moderator actions.
- AI/search/recommendation owns indexing, ranking inputs, triage interfaces, and safe defaults.
- Mobile owns API clients, websocket clients, providers, navigation, offline-friendly repositories, and visual integration from the downloaded UI references.
- Infra owns local orchestration, websocket proxying, queue topology, dependency-health checks, and non-deployment CI validation.

## Invariants

- Do not reintroduce non-canonical payment providers.
- Do not reintroduce the former women's district name; Vively is the women's wellness district.
- Do not expose store entities as tip recipients.
- Public monetization language stays Tips/Tipping.
- Do not show support-group participant names by default.
- Do not give audience users creator-owned video-stage privileges in broadcast rooms.
- Do not generate replay access without checking room/replay access policy.

## Development Order

1. Keep contracts and schema ahead of service implementation.
2. Replace stubs with deterministic local baselines before adding provider APIs.
3. Add durable Prisma persistence once service boundaries stop moving.
4. Add queue workers after service methods expose idempotent commands.
5. Add production deployment hardening only after local feature workflows are complete.

## Next Blockers

- Persist the local baselines through Prisma without changing the public contracts.
- Add idempotency, callback, and reconciliation tests around payment and wallet flows.
- Wire queue-backed replay, moderation, search indexing, and notification jobs.
- Add Flutter dependency manifest and route integration so mobile analysis can become a real gate.
- Keep docs and sidebar progress aligned with verification output after each thread lands.
