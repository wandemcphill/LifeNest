# LifeNest — API Overview

*Companion reference to [Technical_Whitepaper.md](Technical_Whitepaper.md) and [System_Architecture.md](System_Architecture.md). This is a structural summary of the backend surface, not a full endpoint-by-endpoint API reference — that level of detail would need to be generated from the NestJS route decorators directly (e.g. via a Swagger/OpenAPI export) and was out of scope for this documentation pass.*

## Shape

- **Framework:** NestJS (`@nestjs/common`, `@nestjs/core` — root `package.json`), organized as **82 feature modules** under `apps/api/src/modules/`.
- **Contracts:** `packages/contracts` holds shared route/DTO definitions consumed by both `apps/admin` and (per contract-parity checks) `apps/mobile`.
- **Auth:** every route is guarded globally by `GlobalAuthGuard` (JWT) unless explicitly marked `@Public()` (`app.module.ts`, `common/guards/global-auth.guard.ts`). Role-based access uses a `RolesGuard` layered on top; roles are re-read from the database on every request via the JWT strategy, so a role change (e.g. verification-triggered elevation) takes effect on the next request without re-login.
- **Feature flags:** a `FeatureFlagsGuard` + `@RequireFeature` decorator exist and are actively applied to a specific subset of controllers (organizations, org-commerce, eligibility, donor, life-credits, assistant) — **not** applied to the core clinical path (consultations, prescriptions, lab orders, pharmacy verification), which run unconditionally.

## Module Groupings (representative, by domain)

| Domain | Representative modules |
|---|---|
| Creator economy | tipping, coins, subscriptions, posting-fees, livestream-boosts, rooms |
| Healthcare | consultations, verification (professional), pharmacy storefronts, health-vault, hospital/lab directories |
| Institutions | organizations, org-commerce, eligibility, donor, life-credits |
| Platform infrastructure | wallet, payments, commission-policy, feature-flags, assistant, audit |

*(This table is illustrative of groupings observed during this documentation pass, not an exhaustive module manifest — see `apps/api/src/modules/` directly for the full list of 82.)*

## Payments Integration

Paystack and Korapay are both integrated as payment providers under `apps/api/src/modules/payments/`, with automatic failover between them and webhook-based reconciliation. Webhook idempotency uses a "leased inbox" pattern to prevent duplicate processing.

## Known Gap in This Overview

A formal OpenAPI/Swagger export was not generated as part of this pass — a future revision of this document should include one so external integrators (e.g. a partner building against LifeNest's API) have a machine-readable contract rather than this narrative summary.
