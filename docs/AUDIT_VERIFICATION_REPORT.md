# LifeNest Deep Audit — Independent Verification Report

**Thread:** AL — Independent Forensic Audit Verification
**Mode:** Audit only. No code, tests, schemas, or configs were modified.
**Authority:** Source code in the current canonical tree (`LifeNestOmegaMerged`).
**Verification date:** 2026-06-11

---

## Files Inspected (primary sources)

Backend / financial core:
- `apps/api/src/modules/payments/payment.service.ts` (2,899 lines, read in full)
- `apps/api/src/modules/wallet/wallet.service.ts` (2,821 lines, read in full)
- `apps/api/src/modules/payments/providers/paystack.provider.ts`
- `apps/api/src/modules/payments/providers/korapay.provider.ts`
- `apps/api/src/modules/protected-transactions/protected-transactions.service.ts` (types + entry path)
- `apps/api/src/modules/subscriptions/subscriptions.controller.ts`
- `apps/api/src/modules/subscriptions/subscription.service.ts`
- `apps/api/src/common/runtime/runtime-env.ts`
- `apps/api/src/main.ts`, `apps/api/src/app.module.ts` (guard wiring, via grep)
- `apps/api/src/common/guards/global-auth.guard.ts` (via grep)

Infrastructure / deployment:
- `render.yaml`

Admin app:
- `apps/admin/src/lib/admin-api.ts`
- `apps/admin/src/modules/finance/platform-revenue.ts`
- `apps/admin/src/modules/reports/reports.service.ts`
- `apps/admin/src/pages/*` (12 page entry points, classified via import/state grep)

Mobile app:
- `apps/mobile/lib/features/**` (folder + file inventory; representative screens)

Certifications cross-referenced:
- `docs/FINANCIAL_INTEGRITY_CERTIFICATION.md`
- (indexed: `PAYMENT_CERTIFICATION_REPORT.md`, `STORAGE_IMPLEMENTATION_REPORT.md`, `FLUTTER_STORAGE_CERTIFICATION.md`, `REALTIME_HARDENING_REPORT.md`, `NOTIFICATION_IMPLEMENTATION_REPORT.md`, `LIVEKIT_MIGRATION_COMPLETION_REPORT.md`, `FINANCIAL_EDGE_CASE_COMPLETION_REPORT.md`)

> Scope note: Realtime, Storage, and Notification subsystems were inventoried but not exhaustively line-audited. Scores for those areas carry lower confidence and are flagged accordingly.

---

# Executive Summary

The Deep Audit is **Partially Outdated but directionally accurate**. Its core thesis — that LifeNest's financial state is anchored in in-memory structures and is therefore exposed to multi-instance divergence — is **confirmed by source code** for wallet balances and subscriptions, and is independently corroborated by the project's own `FINANCIAL_INTEGRITY_CERTIFICATION.md`.

However, the audit's framing materially **understates the durable hardening that exists today**:

- Payment **status transitions** are DB-authoritative (persisted-first reads + optimistic `updateMany` with status guards), not memory-authoritative.
- Webhook **idempotency** is DB-backed with a lease-based claim (`paymentWebhookReceipt`), cross-replica safe for the *same* event id.
- The wallet ledger is a **hash-chained, double-entry, negative-balance-protected** structure with `businessKey`-unique durable rows and synchronous persistence on money paths.
- Webhook signatures use correct HMAC (`sha512`/`sha256`) with constant-time comparison, and production/staging boot **fails closed** without webhook secrets.

The most material *confirmed* risks in current code are:
1. **Wallet balance computation is single-process-authoritative** and runs on a **2-instance web tier** (`render.yaml: numInstances: 2`) with **no distributed lock or optimistic balance versioning** → divergent balances/hash-chains under concurrency. (High)
2. **Subscription endpoints have no object-level authorization** (BOLA/IDOR) and **no persistence at all** (pure in-memory `Map`). (High)
3. **Admin "Revenue/Reports/Rooms/Hospitals/Support" pages render static fabricated data**, not ledger-derived figures. (Medium)

Both the Deep Audit *and* the 2026-06-05 financial certification are themselves **outdated on the reversal-gap finding**: current `payment.service.ts` contains `reverseSettledTransaction()` orchestrating wallet top-up and settlement reversals on refund/chargeback webhooks — capability the cert marked `FAIL`.

**Overall confidence: 88 / 100.**

---

# Verified Findings

### VF-1 — Wallet balances are in-memory-authoritative (Section 1)
`WalletService` holds `ledger: WalletLedgerEntry[]` and `balances: Map` as runtime authority (`wallet.service.ts:278-279`). New balances are computed from the **in-memory** balance map, not a locked DB read (`appendEntry` → `getBalanceRecord` → `balanceAfter`, `wallet.service.ts:1326-1335`). DB `wallet.availableBalance` is a denormalized mirror written via `upsert` with **last-writer-wins** semantics and no version guard (`wallet.service.ts:2169-2179`). **Classification: CONFIRMED.**

### VF-2 — Multi-instance deployment can diverge financial state (Section 1)
`render.yaml:96` sets `numInstances: 2` for `lifenest-staging-api`. Webhook settlement runs on this web tier. No distributed lock, leader election, or optimistic concurrency guards the wallet balance/hash-chain (grep for `distributed-lock|single-writer|leader|wallet.*lock` in `apps/api/src/modules/wallet` → **no matches**). Two replicas compute `balanceAfter`/`previousHash` from independent local memory → divergent running balances and divergent hash chains; `reconcileLedgerBalances` (`wallet.service.ts:1184`) *detects* but does not *prevent* this. Independently corroborated by `FINANCIAL_INTEGRITY_CERTIFICATION.md:45` ("first-time concurrent requests … from two API pods can still race"). **Classification: CONFIRMED.**

### VF-3 — State is rebuilt on boot from persistence (Section 1)
Both services hydrate on startup: `PaymentService.onModuleInit → hydrateFromPrisma` (`payment.service.ts:340-342`, `1995-2047`) and `WalletService.onModuleInit → hydrateFromPrisma` (`wallet.service.ts:296-298`, `1644-1725`). **Classification: CONFIRMED.**

### VF-4 — Some persistence paths are fire-and-forget (Section 1)
The synchronous `initializeTransaction` persists intent via `void this.persistPaymentTransaction(...).catch(() => undefined)` (`payment.service.ts:436`). The generic `appendEntry` default path is also fire-and-forget (`wallet.service.ts:1372-1374`). **Mitigation observed:** all money-moving callers (`settlePayment`, `recordCredit`, `recordDebit`, `requestPayout`, `transitionPayout`) pass `{persist:false}` and then `await persistLedgerEntry(...)` synchronously (`wallet.service.ts:382-383, 521, 582, 982-983, 1065`). **Classification: CONFIRMED (narrow — applies to intent creation and generic appends, not the settlement/credit/debit/payout money paths).**

### VF-5 — Unsigned webhooks accepted when no secret configured (Section 2)
`verifyWebhookSignature` sets `required = Boolean(secret)` (`payment.service.ts:830`). With no secret it returns `{required:false, verified:false, reason:'secret_not_configured'}` (`payment.service.ts:832-843`). `processWebhook` rejects only when `signature.required && !signature.verified` (`payment.service.ts:621`) → with no secret, the reject branch is skipped and the event proceeds to settlement. **Classification: CONFIRMED — but reachable only in non-strict (development) runtime; see PC-1.**

### VF-6 — Subscription endpoints lack object-level authorization (Section 3)
`SubscriptionsController.list` accepts `userId`/`creatorId` directly from query params and passes them unmodified to the service (`subscriptions.controller.ts:13-20`). `revenue` accepts `creatorId` from query (`:32-35`). `listSubscriptions` filters purely by the caller-supplied `userId`/`creatorId` (`subscription.service.ts:108-113`); `revenueSummary` aggregates by caller-supplied `creatorId` (`:158-172`). No ownership check correlates the JWT principal to the requested ids. A global `GlobalAuthGuard` (`app.module.ts:98-99`, JWT) requires *authentication*, but **no authorization** — any authenticated user can read any user's subscriptions and any creator's revenue. **Classification: CONFIRMED (BOLA/IDOR).**

### VF-7 — Subscriptions have zero persistence (Section 3, beyond audit)
`SubscriptionService` stores everything in a plain in-memory `Map` (`subscription.service.ts:30`) with no Prisma calls anywhere in the file. Subscription state and the revenue figures derived from it are **ephemeral** (lost on restart) and **divergent across the 2 web replicas**. **Classification: CONFIRMED (independent finding, more severe than audit stated).**

### VF-8 — Admin Revenue/Reports/Rooms/Hospitals/Support pages are static mock (Section 5)
`apps/admin/src/modules/finance/platform-revenue.ts` is a hardcoded literal `{ monthlyRevenue: 12000000, creatorPayouts: 7000000, platformCommission: 5000000 }`; the Revenue page imports it directly (`pages/revenue/index.tsx:2,21-23`). `ReportsService.resolveReport` is a stub returning `{resolved:true,id}` (`reports/reports.service.ts:2-9`). Pages `reports`, `rooms`, `hospitals`, `support-escalations`, `verifications` seed `useState(<static array>)` with no API load (grep evidence). **Classification: CONFIRMED.**

### VF-9 — Negative-balance protection and ledger integrity (Section 4)
`appendEntry` throws on `balanceAfter < 0` (`wallet.service.ts:1337-1339`). Every mutating method calls `assertLedgerIntegrity()` first (`:313, 467, 537, 598, 700, 860, 1015, 1148`). The chain validates sequence, `previousHash`, per-entry `sha256` hash, and replayed balances (`findLedgerIntegrityFailures`, `:1564-1621`). **Classification: SAFE — CONFIRMED present.**

---

# Rejected Findings

### RF-1 — "PaymentService uses in-memory Maps as primary state" (as a blanket claim) (Section 1)
Rejected as stated. Payment **status transitions** are DB-authoritative: `applyWebhookStatus` reads the persisted row first (`payment.service.ts:1571`), forces a hydrate if absent (`:1580-1587`), and applies the change via optimistic `updateMany` constrained to legal prior statuses (`:1615-1633`) before re-reading the durable row into the map (`:1634-1636`). The map is a **hydrated cache that follows the DB**, not the source of truth for status. (The claim *is* true for wallet balances — see VF-1 — and for subscriptions — VF-7.)

### RF-2 — "Forged webhook events may reach settlement" (in production) (Section 2)
Rejected for production/staging. `runtime-env.ts:21-24` lists `PAYSTACK_WEBHOOK_SECRET` and `KORAPAY_WEBHOOK_SECRET` as critical vars; `isStrictRuntime` is true for `production`/`staging`/`certification` (`:139-145`); missing criticals `throw` and abort boot (`:83-93`); `validateRuntimeEnvironment({service:'api'})` is invoked at bootstrap (`main.ts:14`). With a secret present, `required` is true and any unsigned/invalid event is rejected at `payment.service.ts:621`. Signature verification itself is cryptographically sound — HMAC-`sha512` (Paystack) / HMAC-`sha256` (Korapay) with `timingSafeEqual` (`paystack.provider.ts:164-199`, `korapay.provider.ts:164-209`). Forged settlement in production is **not** reachable.

### RF-3 — "No duplicate-settlement protection" (Section 4, implied)
Rejected. Webhook idempotency is DB-backed with a lease claim (`claimWebhookForProcessing`, `payment.service.ts:942-1099`, `paymentWebhookReceipt` unique `key`). Wallet duplicate suppression exists in-memory (`findEntryByBusinessKey`, settlement/reversal keyed maps) and durably via the `ledgerEntry.businessKey` unique constraint checked before insert (`wallet.service.ts:2075-2135, 2182-2202`).

---

# Partially Correct Findings

### PC-1 — "Missing webhook secrets may allow unsigned webhooks / runtime may fail open" (Section 2)
**PARTIALLY CONFIRMED.** True in code and reachable in **development / non-strict runtime** (VF-5). **Mitigated in production/staging** by fail-closed env validation (RF-2). The fail-open is real but environment-gated; it is a dev-safety/defense-in-depth gap, not a production settlement exposure.

### PC-2 — "Prisma persistence is best-effort in some paths" (Section 1)
**PARTIALLY CONFIRMED.** True for payment *intent* creation and generic ledger appends (VF-4); **false** for the settlement/credit/debit/payout money paths, which `await` persistence inside `$transaction` wrappers (`wallet.service.ts:2160-2226`, `payment.service.ts:2187-2211`).

### PC-3 — "Subscription controller trusts userId from request / users can query other users / revenue exposed" (Section 3)
**CONFIRMED in substance, with one clarification.** The authorization flaw is fully real (VF-6). The clarification: a global JWT guard *does* require the caller to be authenticated — the attacker must be a logged-in user, not anonymous. The audit's phrasing implies no auth at all; in fact it is broken **authorization**, not absent **authentication**.

### PC-4 — Reversal / chargeback accounting (Section 4)
**PARTIALLY CORRECT and the audit + the 2026-06-05 cert are both OUTDATED here.** Current `payment.service.ts` contains `reverseSettledTransaction()` (`:1844-1955`) that, on `refunded`/`reversed` webhooks, orchestrates `wallet.reverseCredit` for `wallet_topup` (`:1872-1914`) and `wallet.reverseSettlement` for settlement purposes (`:1916-1954`), plus protected-transaction reversal delegation (`:1856-1868`). The cert's "FAIL — no automatic reversal" (`FINANCIAL_INTEGRITY_CERTIFICATION.md:22,53`) is contradicted by current code. **Residual gap:** reversal amount uses transaction gross with shortfall accounting; real **payout-provider execution** is still absent (cert `:58`), and refunds depend on the same in-memory balance authority as VF-1.

### PC-5 — Admin dashboard reality (Section 5)
**PARTIALLY CORRECT.** The audit implies the admin app is broadly unreal. In fact it is a **mix**: `moderation`, `protected-transactions`, `observability`, and `auth` are wired to a real, well-built API client (`admin-api.ts`, token refresh + retry + typed endpoints); `revenue`, `reports`, `rooms`, `hospitals`, `support-escalations`, and `verifications` render static seed/mock data.

---

# Section-by-Section Classification

## Section 1 — Financial State Authority
1. **System of record:** *Split.* Payment status + webhook idempotency = Postgres-authoritative. Wallet balances + ledger hash-chain = in-memory-authoritative with DB as durable mirror/hydration source. Subscriptions = in-memory only.
2. **Memory-backed:** wallet running balances, hash chain, settlement/payout indexes, **all** subscription state, payment-transaction working cache.
3. **DB-backed:** `paymentTransaction`, `paymentWebhookReceipt`, `paymentReconciliationReport`, `wallet`, `ledgerEntry` (businessKey-unique), `payout`.
4. **Memory authoritative vs cached:** authoritative for wallet balance *computation* (PASS→ memory); cached for payment status (memory follows DB).
5. **Writes sync vs async:** money paths synchronous/awaited; intent creation + generic appends fire-and-forget.
6. **Survives restart:** wallet ledger, payouts, payment status, webhook receipts (hydrated). **Does NOT survive:** subscriptions.
7. **Survives multiple replicas:** payment status/webhook (same-event) = yes; wallet balance integrity = **no**; subscriptions = **no**.
8. **Balances from DB or memory:** computed from memory, mirrored to DB.
9. **Payouts durable:** yes (ledger debit + payout row + reversal lineage), minus real provider execution.
10. **Settlements durable:** yes (double-entry ledger rows, businessKey-unique).

| Audit claim | Verdict |
|---|---|
| PaymentService uses in-memory Maps as primary state | PARTIAL |
| WalletService uses in-memory balances/ledger as authority | PASS |
| Prisma persistence best-effort in some paths | PARTIAL |
| Multi-instance could diverge financial state | PASS (confirmed) |
| State rebuilt on boot from persistence | PASS |

## Section 2 — Webhook Security
1. Unsigned accepted? Yes, only when no secret configured.
2. Conditions? `secret` unset → `required=false` → reject branch skipped.
3. Development: fail-open possible (non-strict runtime).
4. Staging: fail-closed (boot aborts without secret).
5. Production: fail-closed.
6. Secrets mandatory? Yes in strict runtime (prod/staging/certification).
7/8. Settle on verification failure? Only in dev with no secret; never when a secret is present (verified→reject at `:621`).
9. Runtime prevents deploy without secrets? Yes (`runtime-env.ts:56-93`, invoked `main.ts:14`).

| Audit claim | Verdict |
|---|---|
| Missing secrets may allow unsigned webhooks | PARTIALLY CONFIRMED (dev only) |
| Runtime may fail open | PARTIALLY CONFIRMED (dev only) |
| Forged events may reach settlement | REJECTED for prod/staging; PARTIALLY CONFIRMED for dev |

## Section 3 — Subscription Authorization
1. Identity origin: query param (untrusted), not JWT principal.
2. userId from query/body: yes (`controller:15,19`).
3. View another user's subscriptions: yes.
4. View creator revenue unauthorized: yes (any authenticated user).
5. Ownership enforcement: none.

| Audit claim | Verdict |
|---|---|
| Controller trusts userId from request | CONFIRMED |
| Users can query other users | CONFIRMED |
| Revenue visibility exposed | CONFIRMED |

## Section 4 — Financial Integrity
| Area | Classification | Evidence |
|---|---|---|
| Double-entry accounting | SAFE | platform + recipient entries per settlement (`wallet:351-371`) |
| Split enforcement | SAFE | `assertFortySixtySettlement` (`:1434-1443`), `assertFortySixtySplit` (`payment:2450-2458`) |
| 40/60 invariants | SAFE | `0.4`/`0.6` + balance assertion |
| Escrow accounting | SAFE | `recordEscrowProtectionFee` (`:814-854`); escrow status machine in protected-transactions |
| Escrow release accounting | SAFE | release attempts/idempotency/PIN-QR replay states (`protected-transactions` types) |
| Refund accounting | WARNING | `reverseCredit`/`reverseSettlement` exist (`:597-785`); depend on in-memory balance authority |
| Chargeback accounting | WARNING | handled via `reverseSettledTransaction` (`payment:1844-1955`); no provider refund execution |
| Idempotency protection | SAFE | businessKey-unique ledger + webhook lease claim |
| Duplicate settlement protection | SAFE | settlement map + businessKey + receipt inbox |
| Negative balance protection | SAFE | throw on `balanceAfter<0` (`:1337-1339`) |
| Payout integrity | WARNING | insufficient-funds rejection + reversal lineage; no real provider payout |
| Ledger consistency | WARNING | hash-chain valid **per process**; multi-replica divergence risk (VF-2) |

## Section 5 — Admin Dashboard Reality

| Page | Static? | API-backed? | Mock? | Prod-ready? | Source |
|---|---|---|---|---|---|
| Dashboard (index) | likely | partial | possible | Partial | `pages/index.tsx` |
| Revenue | Yes | No | Yes | **No** | `pages/revenue/index.tsx` + `modules/finance/platform-revenue.ts` |
| Reports | Yes | No (stub service) | Yes | **No** | `pages/reports/index.tsx` + `modules/reports/reports.service.ts` |
| Hospitals | Yes | No | Yes | **No** | `pages/hospitals/index.tsx` |
| Rooms | Yes | No | Yes | **No** | `pages/rooms/index.tsx` |
| Support escalations | Yes | No | Yes | **No** | `pages/support-escalations/index.tsx` |
| Verifications | Yes (seed) | API exists, page not wired | Yes | Partial | `pages/verifications/index.tsx` + `admin-api.ts` |
| Moderation | No | **Yes** | No | Yes | `pages/moderation/index.tsx` + `modules/moderation/*` |
| Protected transactions | No | **Yes** | No | Yes | `pages/protected-transactions/index.tsx` + `admin-api.ts` |
| Observability | No | **Yes** | No | Yes | `pages/observability/index.tsx` + `modules/observability/observability.api.ts` |
| Trust monitor | No | **Yes** | No | Yes | `modules/trust/protected-transaction-monitor.tsx` |
| Auth/Login | No | **Yes** | No | Yes | `pages/auth/login.tsx` + `admin-api.ts` |

## Section 6 — Mobile Completeness

Inventory (excluding the design-system refresh scaffolds): ~40 feature folders. Structure convention: `data/` = repository (backend contract), `ui/` or `screens/` = surface, `models/` = DTOs.

| Bucket | Examples | Status |
|---|---|---|
| Complete UI + repository | `health_ai`, `health_vault`, `consultations`, `medical`, `protected_transactions`, `wallet`, `notifications`, `feed`, `live`, `awareness`, `search`, `creator_studio` | UI + `data/` repository present |
| UI shell, partial wiring | `wave3/4/5/6`, `discovery`, `storefronts`, `community/support`, `home/ui` | Shell + repositories, varying depth |
| Repository / contract only | `payments` (`data/payment_repository.dart`, no dedicated screen), `replays` data, `chat` attachment data | Backend contract present, limited UI |
| New design-refresh scaffolds (placeholder) | `home/home_screen.dart`, `splash`, `consultations/consultation_booking_screen.dart`, `pharmacy/prescription_screen.dart`, `feed/nestreel_screen.dart`, `thrivemen/screens/thrivemen_home.dart` | UI only, **mock data + TODO navigation**, not backend-wired |

Major unfinished end-user experiences: the pharmacy ordering→escrow→delivery flow and the refreshed home/NestReel/consultation booking are **UI scaffolds with hardcoded sample data** (e.g. district SnackBar stubs, static medication/pharmacy lists), not connected to the existing repositories. The underlying repositories (`consultation_booking_repository.dart`, `payment_repository.dart`, `protected_transactions_repository.dart`, `wallet_repository.dart`) exist but are not yet bound to the new screens.

## Section 7 — Reconciliation with Certifications

| Major finding | Classification vs current code |
|---|---|
| In-memory financial authority (wallet) | ACCURATE |
| Multi-pod divergence risk | ACCURATE (corroborated by cert `:45`) |
| Persistence "best-effort" everywhere | PARTIALLY OUTDATED (money paths are awaited/transactional) |
| Memory authoritative for payment status | INCORRECT (DB-authoritative now) |
| No webhook signature enforcement | SIGNIFICANTLY OUTDATED (HMAC + fail-closed prod) |
| No automatic refund/chargeback reversal | SIGNIFICANTLY OUTDATED — code now has `reverseSettledTransaction` (both audit *and* 2026-06-05 cert stale here) |
| Subscription authorization gap | ACCURATE |
| Admin dashboards partly mock | ACCURATE |

The Deep Audit reflects an **earlier snapshot**. Several hardening layers (durable webhook inbox, businessKey idempotency, monotonic DB status, hash-chain integrity, refund/settlement reversal, strict env validation) post-date its core claims. The residual structural risks it identified (in-memory balance authority, multi-replica divergence, subscription BOLA, mock admin surfaces) **remain valid today**.

## Section 8 — Production Readiness Reassessment (current code only)

| Domain | Score | Rationale |
|---|---:|---|
| Financial Safety | 70 | Strong ledger integrity, double-entry, idempotency, monotonic status; **−** multi-replica balance authority, no provider payout, refund depends on in-memory balances. Matches cert's 70. |
| Realtime | 74 | Outbox + try/catch fanout fallback observed; not exhaustively audited (lower confidence). |
| Storage | 80 | Signed-URL TTLs, MIME/size limits in `render.yaml`; certs present; not line-audited. |
| Payments | 78 | Sound HMAC, durable inbox, monotonic status, fail-closed secrets; **−** first-request cross-pod race. |
| Notifications | 74 | Service + cert present; not line-audited (lower confidence). |
| Authentication | 74 | Global JWT guard, argon2/bcrypt config, OTP, session revoke; **−** subscription authorization gap is an authZ defect. |
| Admin | 55 | Real API client + 4–5 wired surfaces; **−** revenue/reports/rooms/hospitals/support are fabricated static data. |
| Mobile | 60 | Broad repository layer + many surfaces; **−** flagship refreshed flows are mock scaffolds with TODO wiring. |
| Infrastructure | 70 | Web/worker/scheduler split, Redis, health checks, predeploy prisma; **−** `render.yaml` defines **only a staging environment** (no production block). |
| Deployment | 68 | Strict env validation gates secrets; **−** staging-only topology; 2-instance web tier interacts with VF-2. |

---

# Production Impact (per verified finding)

| ID | Finding | Severity |
|---|---|---|
| VF-2 | Multi-instance wallet balance/hash-chain divergence (2-instance web, no lock) | **Critical** |
| VF-6 | Subscription BOLA/IDOR (any user reads any user's subs + any creator revenue) | **High** |
| VF-7 | Subscriptions have zero persistence (ephemeral + per-replica divergent) | **High** |
| VF-1 | Wallet balance computed from in-memory authority, last-writer-wins DB mirror | **High** |
| PC-4 | Refund/chargeback reverse in-memory balances; no real payout-provider execution | **High** |
| VF-8 / PC-5 | Admin revenue/reports/rooms/hospitals/support render fabricated static data | **Medium** |
| VF-5 / PC-1 | Dev-runtime webhook fail-open when secret absent | **Medium** (prod-mitigated) |
| VF-4 / PC-2 | Fire-and-forget persistence on intent creation / generic appends | **Medium** |
| Mobile (S6) | Flagship refreshed flows are unbound UI mock scaffolds | **Medium** |
| Infra (S8) | `render.yaml` defines staging only; no production environment block | **Medium** |

> VF-2 is rated Critical because it is a money-correctness defect that is *silent* (no error), occurs under normal concurrent load on the declared 2-instance tier, and is only *detected* (not prevented) by reconciliation.

---

# Current Readiness Score

**Composite: 70 / 100 — Conditional / NOT full production-certified.**

This independently reproduces the project's own `FINANCIAL_INTEGRITY_CERTIFICATION.md` verdict (70/100, conditional). The financial core is well-engineered for a single authoritative writer; the gating issue for production is **horizontal-scaling correctness of wallet state** plus the **subscription authorization/persistence** defects and **mock admin financial surfaces**.

---

# Confidence Level

**88 / 100.**

- High confidence (95%+): Sections 1–4 financial core, Section 2 webhook security, Section 3 subscription authorization — all read from full source.
- Medium confidence (80%): Section 5 admin matrix (classified via imports/state seeds + key file reads; individual page bodies not all read in full) and Section 6 mobile matrix (folder/inventory-based; not every screen read line-by-line).
- Lower confidence (70%): Realtime/Storage/Notification scores — inventoried and cert-cross-referenced, not exhaustively line-audited.

---

# Verdict on the Original Deep Audit

**PARTIALLY OUTDATED.**

- **Accurate today:** in-memory wallet authority; multi-instance divergence risk; subscription authorization exposure; partially-mock admin dashboards.
- **Outdated / overstated:** "memory authoritative for payment state" (now DB-authoritative); "persistence best-effort everywhere" (money paths are transactional); "webhooks unprotected / forgeable in production" (HMAC + fail-closed secrets); "no automatic refund/chargeback reversal" (now implemented).
- **Net:** the audit's *risk thesis* holds, but it predates substantial durability/security hardening and should not be cited as-is for current production-readiness decisions. The single highest-priority unresolved item is **horizontal-scale wallet correctness (VF-2)**.

---

## Return Summary

1. **Files inspected:** payment/wallet services (full), both payment providers, protected-transactions, subscriptions controller+service, runtime env validation, app guard wiring, `render.yaml`, admin API client + finance/reports modules + 12 admin pages, mobile feature inventory, financial-integrity certification.
2. **Findings verified:** VF-1…VF-9 (in-memory wallet authority, multi-replica divergence, boot hydration, narrow fire-and-forget, dev webhook fail-open, subscription BOLA, subscription non-persistence, static admin finance pages, ledger safety).
3. **Findings rejected:** RF-1 (blanket "memory primary state"), RF-2 (forgeable webhooks in prod), RF-3 (no duplicate-settlement protection).
4. **Findings partially confirmed:** PC-1 (dev-only fail-open), PC-2 (best-effort only on non-money paths), PC-3 (authZ not authN), PC-4 (reversal now exists; payout execution still absent), PC-5 (admin is mixed real/mock).
5. **Overall confidence score:** 88 / 100.
6. **Original Deep Audit status:** **Partially Outdated** — risk thesis valid, several specific claims superseded by current hardening.
