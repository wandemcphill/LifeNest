# 09 — Revenue Model

*Evidence basis: direct reads of config/service source in `apps/api/src/modules/{tipping,coins,posting-fees,org-commerce,commission-policy,rooms,payments}` in this repo (`LifeNestOmegaMerged`). No production telemetry exists at time of writing — see §4 for the explicit no-data disclaimer. Last verified 2026-07-16.*

## 1. Monetization levers found in code

Every row below was confirmed by opening the named source file, not inferred from documentation. "Active/enforced" means the code path actually debits/credits the platform float on a real transaction today; "built but off" means the mechanism is fully wired but its default rate is zero.

| # | Revenue lever | Mechanism | Default rate | Config knob(s) | Source file | Status |
|---|---|---|---|---|---|---|
| 1 | Escrow / marketplace commission | Category-aware take on protected (escrowed) transactions: consultations, lab orders, prescriptions, healthcare bookings, orders, room rentals, content licenses | **40%** per category by default (Phase A), each category capped by a `MAX_EFFECTIVE_PERCENT` ceiling (60% for most categories, 0% for `coin_tip`) | Per-category `CommissionPolicy` objects, resolved by `CommissionPolicyService`; legacy invariant was `assertFortySixtySplit` | `apps/api/src/modules/commission-policy/commission-policy.service.ts` | **Active/enforced** — replaces the old global hardcode; re-pricing any category is a config change |
| 2 | Universal tipping commission | Platform cut on every tip (video/photo/reel/profile/livestream) | **40%**, admin-overridable at runtime | `TIP_COMMISSION_PERCENT` (env seed) via `TipCommissionConfig.setPercent()` | `apps/api/src/modules/tipping/tip-commission.config.ts` | **Active/enforced** |
| 3 | Coin → NGN conversion | Creator burns coins for withdrawable NGN: `gross = coins × rate`, `fee = gross × feePercent`, `net = gross − fee`, credited from the platform float | rate **0.8** NGN/coin, fee **10%** — both admin-overridable at runtime | `COIN_CONVERSION_RATE`, `COIN_CONVERSION_FEE_PERCENT` via `CoinConversionService.setConfig()` | `apps/api/src/modules/coins/coin-conversion.service.ts` | **Active/enforced** — idempotent on `reference`, audit-logged on config change |
| 4 | Creator posting fees | Optional per-post charge (photo/video/featured) debited from the creator's spendable wallet before publish | **0 (off)** for all three post types by default | `PHOTO_POST_FEE`, `VIDEO_POST_FEE`, `FEATURED_POST_FEE` via `PostingFeeConfig.set()` | `apps/api/src/modules/posting-fees/posting-fee.config.ts` | **Built but off** — mechanism is fully coded (validated, clamped, admin-settable) but ships at zero |
| 5 | Livestream gifting | Viewer gifts (coins or NGN) during livestreams; commission applied via the tip-commission rate | Same as lever #2 (40%) | `TIP_COMMISSION_PERCENT` | shares `tip-commission.config.ts` | **Active/enforced** |
| 6 | Creator subscriptions | Recurring NGN fan support, gates rooms/content; commission applied via the `subscription` commission-policy category | 40% default (per commission-policy table), auto-renewal **not built** (subscriptions expire and must be manually repurchased — stated product decision) | `subscription` category in `CommissionPolicyService` | `commission-policy.service.ts` | **Active/enforced** for the take-rate; **explicitly not built** for auto-renewal (by design, not a gap) |
| 7 | Paid room access | Per-room price for FREE / SUBSCRIPTION / ONE_TIME / INVITE_ONLY rooms | Per-room, set at room creation | `Room.accessPriceNgn` field, `room_access` commission-policy category | `apps/api/src/modules/rooms/room.service.ts`, `controllers/room-access.controller.ts`, `schema.prisma` | **Active/enforced** |
| 8 | Institution / org-commerce commission | Commission on organization service-listing bookings, paid over escrow (`healthcare_booking`) | **10%**, admin-overridable at runtime | `ORG_COMMERCE_COMMISSION_PERCENT` via `OrgCommerceCommissionConfig.setPercent()` | `apps/api/src/modules/org-commerce/org-commerce-commission.config.ts` | **Active/enforced** — the service's own comment notes it "drives the reported commission/net split only — the ledger/escrow remain the source of truth for money actually moved" |

### Non-revenue currency (structurally excluded from take-rate)
- **Life Credits**: 1 credit = ₦1 discount at checkout; explicitly non-cashable, no withdrawal path. Not a revenue lever — a retention/loyalty mechanic.
- **`coin_tip` category**: `MAX_EFFECTIVE_PERCENT.coin_tip = 0` in the commission-policy table — coins are closed-loop; the code comments state the platform's margin on coins is already taken at the on-ramp spread (lever #3), so a second commission on coin-denominated tips would double-count.

## 2. Where the money settles

All commission cuts land in durable platform float accounts — `platform:fees` (NGN) and `platform:coins` (coins) — via the same advisory-locked, hash-chained wallet ledger used for user balances (confirmed in `coin-conversion.service.ts`: the platform float is debited and the creator wallet credited in the same operation, both idempotent on a shared `reference`). Per `LIFENEST_OVERVIEW.md` §2, admins withdraw accumulated platform revenue via `POST /payments/platform-payouts`, disbursed through Paystack/Korapay with idempotency and audit logging — this was not independently re-verified for this document beyond the overview's claim, since the payouts endpoint itself was outside this read's scope.

## 3. Rate configurability (implemented & verified)

Every rate above is admin-configurable without a code deploy: each config class (`TipCommissionConfig`, `OrgCommerceCommissionConfig`, `CoinConversionService`, `PostingFeeConfig`, `CommissionPolicyService`) exposes a runtime setter (`setPercent()`, `setConfig()`, `set()`) that validates/clamps the new value and, in the coin-conversion case, writes an audit-log entry (`coin.conversion.config_updated`) capturing the change. This means the admin "Monetization" panel referenced in `LIFENEST_OVERVIEW.md` §3.D can move these levers live — a material point for investor diligence, since re-pricing does not require an engineering release cycle.

## 4. Explicit disclaimer: no production revenue data exists

**There is no production usage, transaction-volume, or revenue data available for this platform at time of writing.** This document intentionally contains **no ARR figure, no user count, no transaction volume, and no revenue projection derived from real data** — none exists. The platform's code is approved for controlled beta (Production Approval Board, 2026-07-17), but a deploy lag remains between `main` and the live API, and no live creator-payout launch has occurred — so there has been no live transaction history to generate real revenue data from, independent of code readiness.

Any revenue arithmetic below is a **hypothetical illustrative model**, explicitly labeled as such, built only to show how the *mechanics* of the levers above compose into a take — not a forecast.

### ILLUSTRATIVE MODEL (hypothetical, not a projection)

> **Assumptions (all invented for illustration only, not observed data):**
> - 10,000 monthly active fans, each tipping an average of ₦2,000/month.
> - Tip commission at its current default rate of 40% (lever #2).
> - No posting-fee revenue (lever #4 defaults to 0 and is not assumed to be turned on).
>
> Illustrative monthly tip-commission take = 10,000 × ₦2,000 × 40% = **₦8,000,000/month**, *entirely hypothetical*, sensitive linearly to whichever of the two invented assumptions (user count, average tip size) is wrong, and excluding every other lever in the table above.

This model exists only to demonstrate the mechanical shape of the take-rate (volume × rate), not to represent LifeNest's expected or likely revenue. Any reader using it for valuation purposes should discard the assumed inputs and substitute real data once it exists.

## 5. Analyst read

The revenue model is **structurally diversified** (eight distinct levers across three product verticals) and **mechanically mature** (idempotent, admin-configurable, audit-logged) relative to typical early-stage builds — but it is **entirely unvalidated against real usage**. The near-term investor-relevant question is not "does the monetization logic work" (the code strongly suggests it does) but "will real users tip, subscribe, and book at any material volume" — a question this codebase cannot answer, and this document will not pretend to.
