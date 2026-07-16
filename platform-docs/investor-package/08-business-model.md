# 08 — Business Model

*Evidence basis: direct code reads of `apps/api/src/modules/*` in `LifeNestOmegaMerged` (this repo), cross-checked against `LIFENEST_OVERVIEW.md` §1–5. Last verified 2026-07-16.*

## 1. What kind of business this is

LifeNest is a **multi-sided transaction platform**: it does not primarily sell a subscription or a single product — it takes a cut of money that moves between parties who would otherwise transact off-platform (or not at all). Four sides share one wallet/ledger and one identity/verification backbone:

| Side | Who | What they do on-platform |
|---|---|---|
| **Creators / fans** | Content creators, livestreamers, room hosts; fans/viewers | Post, stream, tip, gift, subscribe, buy/spend coins |
| **Patients / healthcare professionals** | Doctors, pharmacists, laboratories, hospitals; patients | Consultations, prescriptions, pharmacy orders, lab/hospital bookings |
| **Institutions / orgs (Console)** | Pharmacies, labs, hospitals, gyms, wellness brands | Run storefronts, service listings, staff, bookings via the org-scoped Console |
| **Platform admin** | LifeNest operator | Configures commission rates, runs payouts, monitors fraud/reconciliation |

**Implemented & verified**: all four sides exist as real, distinct modules in `apps/api/src/modules` (creator-economy modules: `tipping`, `coins`, `rooms`, `livestream*`, `subscriptions`; healthcare modules: `consultations`, `prescriptions`, `pharmacy`, `laboratories`, `hospitals`; institution modules: `organizations`, `org-commerce`; admin/economy modules: `monetization`/`commission-policy`, `payments`).

## 2. The shared backbone

### 2.1 Wallet / ledger (implemented & verified)
One wallet and coin-ledger system (`apps/api/src/modules/wallet`, `apps/api/src/modules/coins`) underlies every side. Per `LIFENEST_OVERVIEW.md` §4 and confirmed by reading `coin-conversion.service.ts`:
- Balances are Postgres-durable with advisory locks, balance-version markers, and hash-chained ledger entries (not in-memory maps — those are cache/projection only).
- Every money operation carries a deterministic idempotency key (e.g. `coin_conversion:<reference>`, `tip:<k>:sender_debit`), so retries cannot double-charge.
- A platform float account (`platform:fees` for NGN, `platform:coins` for coins) is the single settlement point every commission lands in, regardless of which of the four sides generated it.

### 2.2 Verification → role elevation (implemented & verified)
`apps/api/src/modules/verification/role-elevation.service.ts` (`ProfessionalRoleElevationService`) is the pipeline that turns a generic `user` into a trusted, monetizable identity on any side:
- On registration every account starts at role `user` (hardcoded in `auth.service.ts`, per code comments in `role-elevation.service.ts`).
- When a verification record reaches `approved`, this service elevates `User.role` — derived from **durable data** (the persisted `ProfessionalProfile` or the structural subject type), not from client-supplied input. A pharmacist who submits under the generic `professional` subject type is elevated to `pharmacist`, never miscategorized as `doctor` (see `profileRoleToElevatedRole` / `categoryToElevatedRole`).
- A privilege-rank table (`ROLE_RANK`) makes elevation **monotonic and idempotent**: it never downgrades an account and never touches `moderator`/`admin`.
- Because `JwtStrategy.validate()` re-reads `role` from the database on every request, elevation takes effect on the very next API call — no re-login, no stale-JWT window.

This is the mechanism that lets the same identity/wallet system serve a verified creator, a verified doctor, and a verified pharmacy without three separate trust systems.

### 2.3 Commission engine (implemented & verified — recently generalized)
`apps/api/src/modules/commission-policy/commission-policy.service.ts` (`CommissionPolicyService`) is a single resolver for the platform's take-rate across **every** category of money movement (`tip`, `boost`, `livestream_boost`, `coin_tip`, `consultation`, `lab_order`, `prescription`, `healthcare_booking`, `content_license`, `room_access`, `subscription`, `order`, `room_rental`, `other`). Per its own header comments, this **replaces the previously hardcoded global 40/60 split** (`assertFortySixtySplit`) with category-aware policy objects (`percent`, `flat`, `percent_capped`, `none`), each with a per-category maximum effective take-rate ceiling (`MAX_EFFECTIVE_PERCENT`) so a misconfiguration can never silently overcharge a counterparty. As shipped ("Phase A"), every category defaults to a 40% take to preserve prior behavior; re-pricing any single revenue line is a config change, not a code deploy.

## 3. Financial integrity as a structural moat (implemented & verified)

Per `LIFENEST_OVERVIEW.md` §4 (independently corroborated by the config files read for this document):
- **Fail-closed money services** — if `DATABASE_URL` is set but no durable store is wired, wallet/coin services throw on boot and `/ready` returns 503; a degraded money path cannot silently run.
- **Held earnings** — creator tip/gift earnings are held, not immediately spendable, pending a clearance window (anti-fraud).
- **Automated reconciliation sagas** — a tip orphaned-debit sweeper and a CAS-guarded creator-earnings release run as background BullMQ jobs, proven under real-Postgres concurrency tests per the overview.
- **Automated payouts** — Paystack/Korapay with provider failover, webhook dedup, and reverse-on-failure.

This is a genuine differentiator for a Nigerian fintech-adjacent product: the ledger integrity work is unusually mature for the company's stage, and it is the precondition for creator payouts and institution settlement to be trustworthy at all.

## 4. Non-monetized-by-design lines (implemented & verified, deliberately not revenue)

- **Subscription auto-renewal is intentionally not built** — subscriptions expire and must be manually repurchased. This is a stated product decision, not a gap, per `LIFENEST_OVERVIEW.md` §2.
- **Life Credits are non-cashable** — a loyalty/discount currency (1 credit = ₦1 discount at checkout) with no withdrawal path, structurally separate from the coin economy.

## 5. Business-model classification (analyst view)

LifeNest is best classified as a **vertically-integrated take-rate marketplace with an embedded social/creator layer**, closer in structure to a "Fiverr + Cash App + OnlyFans + a light Practo/telehealth marketplace" hybrid than to a single-category app. The strategic bet is that unifying identity/wallet/verification across otherwise-separate verticals (creator monetization, healthcare marketplace, institutional commerce) lowers the cost of trust and cross-sell for each new vertical added — each new vertical only needs a new commission-policy category and a new verification subject type, not a new financial stack. This is a **structural observation about the architecture as built**, not a projection of realized cross-sell revenue (see `09-revenue-model.md` for the explicit disclaimer on the absence of production usage data).
