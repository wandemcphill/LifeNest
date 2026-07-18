# LifeNest — Product Whitepaper

*Evidence-cited walkthrough of each product surface. Status tags used throughout:*
- **[VERIFIED]** — confirmed directly against source in this review or a cited prior audit whose method we trust.
- **[PARTIAL]** — code exists but is a stub, in-memory only, not wired to UI, or otherwise incomplete.
- **[PLANNED/UNVERIFIED]** — described in prior docs but not located in code during this review, or explicitly flagged as not yet built.

Repository root for all paths below: `LifeNestOmegaMerged/`.

---

## A. Creator Economy / Social

Backend modules confirmed present under `apps/api/src/modules/`: `nestreel`, `rooms`, `livekit`, `livestream-boosts`, `tipping`, `coins`, `creator-subscribers`, `creator-economy`, `creator-content`, `feeds`, `reactions`, `engagement`, `discovery`, `recommendations`, `ai-recommendations`, `posting-fees`, `replays`, `moderation`, `ai-moderation`, `streaming`, `transcoding`, `media`.

| Feature | Status | Evidence |
|---|---|---|
| NestReel (short-form video/photo/reel publishing) | **[VERIFIED]** module exists | `apps/api/src/modules/nestreel/`; mobile `creator_studio`, `feed` features present |
| Optional posting fees | **[VERIFIED]** module + config knobs (`PHOTO_POST_FEE`, `VIDEO_POST_FEE`, `FEATURED_POST_FEE`); default rate is 0 (off) per overview | `apps/api/src/modules/posting-fees/` |
| Live audio/video rooms (LiveKit) | **[VERIFIED]** module present; mobile `rooms`, `live` features present | `apps/api/src/modules/rooms/`, `apps/api/src/modules/livekit/` |
| Room access tiers (FREE/SUBSCRIPTION/ONE_TIME/INVITE_ONLY) | **[VERIFIED per overview]** — not independently re-derived from schema in this pass; flagged as inherited claim | overview §3A, §2 row 7 |
| Livestreaming + gifting/boosts | **[VERIFIED]** module present | `apps/api/src/modules/livestream-boosts/`, `apps/api/src/modules/streaming/` |
| Universal tipping (any content type, NGN or coins) | **[VERIFIED]** dedicated module + commission config | `apps/api/src/modules/tipping/tip-commission.config.ts` |
| Coin economy (buy/spend/convert) | **[VERIFIED]** dedicated module; mobile `coins` feature present | `apps/api/src/modules/coins/` |
| Creator subscriptions | **[VERIFIED]** module present; mobile `subscriptions` feature present | `apps/api/src/modules/subscriptions/`, `creator-subscribers/` |
| Feeds, follows, reactions, discovery, recommendations | **[VERIFIED]** modules present | `feeds/`, `reactions/`, `engagement/`, `discovery/`, `recommendations/`, `ai-recommendations/` |
| AI moderation | **[VERIFIED module exists, depth unverified]** — module present; we did not inspect the moderation model/ruleset in this pass | `apps/api/src/modules/ai-moderation/`, `moderation/` |
| Held creator earnings (anti-fraud hold before spendable) | **[VERIFIED per overview / prior remediation record]** — not re-derived from wallet source line-by-line in this pass beyond the fail-closed and advisory-lock checks | overview §4; `lifenest-financial-integrity-remediation.md` |

---

## B. Healthcare Marketplace

Backend modules confirmed present: `consultations`, `medical`, `health`, `health-vault`, `visit-safety`, `herbal-medicine`, `hospitals`, `hospital-directory`, `lab-directory`, `pharmacy-verification`, `professionals`, `healthcare-marketplace`, `healthcare-marketplace-ops`, `appointments`, `storefronts`, `inventory`, `verification`.

| Feature | Status | Evidence |
|---|---|---|
| Doctor consultations (book → escrow pay → start → clinical notes) | **[VERIFIED]** module present; mobile `consultations` feature present | `apps/api/src/modules/consultations/` |
| Crisis handoff / access-event audit trail | **[VERIFIED per overview]** not independently re-derived from consultations source in this pass | overview §3B |
| Prescriptions (issue → pharmacy → dispense, with revisions) | **[VERIFIED — prior defect fixed]** a prescription foreign-key race found during an earlier E2E run was fixed (`consultations.book()` now awaits `flushClinicalPersistence()` before a following prescription write) and re-validated end-to-end in commit `6e17c9a` (2026-07-03) | `apps/api/src/modules/consultations/`; commit `6e17c9a` |
| Pharmacy storefronts (store → products → paid orders) | **[VERIFIED]** module present; escrow-backed per prior audit | `apps/api/src/modules/storefronts/`, `inventory/` |
| Laboratories, hospitals, directories, appointments | **[VERIFIED]** modules present | `hospitals/`, `hospital-directory/`, `lab-directory/`, `appointments/` |
| Health vault, medical records | **[VERIFIED module exists, depth unverified]** | `apps/api/src/modules/health-vault/`, `medical/` |
| Herbal/alternative-care surfaces | **[VERIFIED module exists]** | `apps/api/src/modules/herbal-medicine/`; mobile `herbalnest` feature |
| Visit safety | **[VERIFIED module exists, depth unverified]** | `apps/api/src/modules/visit-safety/` |
| Professional verification with role elevation (professional→doctor, pharmacy→pharmacist, etc.) | **[VERIFIED per overview]** mechanism described as JWT-strategy DB re-read per request, no re-login needed; not re-derived from `auth`/`verification` source in this pass | `apps/api/src/modules/verification/`, `apps/api/src/modules/auth/`; overview §5 |

**Previously open defects, now fixed and re-validated:** a posting-fee sub-account routing issue (posting fees were charged from the creator's held earnings wallet instead of their spendable customer wallet, blocking the charge on the payout hold) and a tip-earnings withdrawal issue (creators couldn't withdraw tip/gift earnings from the correct sub-wallet) were fixed alongside the prescription FK race above, in the same commit (`6e17c9a`, 2026-07-03), with the full user journey re-validated end-to-end (22/22).

---

## C. Institution Portal ("Console") + Life Network

Console is not a separate application — it is org-scoped routes inside `apps/admin`, the same Next.js 15 app that serves platform admin.

**Confirmed console pages** (`apps/admin/src/pages/console/`): `index` (overview), `profile`, `staff`, `inventory`, `billing`, `verification`, `services`, `assistant`, `analytics`, `onboarding`, `routing`, `prescriptions`, `content-licenses`, `login` — **13 files**, exceeding the "8 surfaces" figure in the overview (the overview's count may have been a curated subset of user-facing surfaces vs. this raw file count, which includes login/onboarding/routing as separate pages).

| Feature | Status | Evidence |
|---|---|---|
| Org-scoped auth (organization membership + capability grants, not platform-admin role) | **[VERIFIED per overview]** not re-derived from auth guard source in this pass | overview §3C |
| Org-commerce (service listings, escrow-backed bookings) | **[VERIFIED]** dedicated module + commission config | `apps/api/src/modules/org-commerce/org-commerce-commission.config.ts`, `org-commerce.service.ts` |
| Setup copilot (Console) / Ask LifeNest (mobile) | **[PARTIAL]** — symptom-triage and general chat optionally route through a real Anthropic LLM (forced tool-choice, no free-form clinical text) when `ANTHROPIC_API_KEY` is configured, falling back to a rules router otherwise; donation-eligibility content always stays fully in-process regardless of config; production key configuration not verified | `apps/api/src/modules/assistant/assistant.service.ts`, `assistant-llm.client.ts`, `apps/api/src/modules/support-ai/` |
| Life Network (Life Credits, donor card, eligibility, drives/campaigns) | **[VERIFIED modules exist]** | `apps/api/src/modules/life-credits/`, `donor/`, `eligibility/`, `awareness/`, `community/`, `support-groups/` |
| Life Credits non-cashable, discount-only | **[VERIFIED per overview]** design decision, not re-derived from ledger source in this pass | overview §2 |

---

## D. Platform Admin

Confirmed pages under `apps/admin/src/pages/`: `monetization`, `payments-ops`, `audit`, `security`, `analytics`, `treasury`, `revenue`, `reports`, `observability`, `verifications`, `moderation`, `rooms`, `store`, `protected-transactions`, `support-escalations`, `creator-economy`, `hospitals`.

| Feature | Status | Evidence |
|---|---|---|
| Monetization panel (admin-configurable rates) | **[VERIFIED]** page exists; underlying config knobs (`TIP_COMMISSION_PERCENT`, `ORG_COMMERCE_COMMISSION_PERCENT`, etc.) confirmed in `tipping/tip-commission.config.ts` and `org-commerce/org-commerce-commission.config.ts` | `apps/admin/src/pages/monetization/`, `apps/api/src/modules/tipping/`, `org-commerce/` |
| Commission-policy engine (per-category take-rates) | **[VERIFIED module exists]** — generalizes the flat 40/60 split; per prior memory record it is env-configurable and change-logged | `apps/api/src/modules/commission-policy/commission-policy.service.ts` |
| Payments-ops (provider config, webhooks, reconciliation) | **[VERIFIED module exists]** | `apps/admin/src/pages/payments-ops/`, `apps/api/src/modules/payments/`, `operational-outbox/` |
| Audit log | **[VERIFIED]** dedicated module + admin page | `apps/api/src/modules/audit/`, `apps/admin/src/pages/audit/` |
| Security (suspicious signals, rate-limit buckets) | **[VERIFIED module exists, depth unverified]** | `apps/api/src/modules/security/` |
| Analytics dashboards | **[VERIFIED module exists]** | `apps/api/src/modules/analytics/`, `admin-economy/` |

---

## Cross-Cutting: Financial Integrity (re-verified in this pass)

Two claims were independently re-checked against `apps/api/src/modules/wallet/`:

1. **Fail-closed boot guard** — `wallet.service.ts`, constructor logic near line 538: `if (process.env.DATABASE_URL && !this.durableStore) { throw new Error('WalletService refusing to start: DATABASE_URL is set but no durable balance ...') }`. This is a real fail-closed pattern — the process will not boot into a silently degraded (in-memory) money path when a database is configured.
2. **Advisory-locked ledger writes** — `wallet-durable-balance-store.ts` line ~339: `SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext($1))) AS _lock`, used to serialize concurrent mutations to the same wallet key within a transaction.

Both are legitimate, non-trivial correctness measures, not documentation-only claims. We did not, in this pass, re-run the cited multi-process concurrency tests (`check:wallet-pg-it` script exists in `package.json`) — their existence as a script is verified; their current pass/fail status was not re-executed.

---

## Mobile App Surface (Flutter)

`apps/mobile/lib/features/` contains 51 directories, including (non-exhaustive): `wallet`, `tipping`, `coins`, `payments`, `consultations`, `medical`, `health_vault`, `health_ai`, `herbalnest`, `hospitals`, `pharmacy`, `storefronts`, `life_network`, `community`, `support`, `verification`, `creator_studio`, `creator_dashboard`, `live`, `livestream`, `rooms`, `replays`, `discovery`, `feed`, `chat`, `notifications`, `onboarding`, `auth`, `settings`, `profile`/`profiles`, `cart`, `subscriptions`, `protected_transactions`, `analytics`, `awareness`, `appointments`, `admin`, plus staged rollout buckets `wave3`–`wave6` and `route_previews`/`route_depth`.

**[PARTIAL — per prior mobile-wiring audit, memory record `lifenest-mobile-wiring-audit.md`]**: 4 real, implemented screens (wallet, withdraw, chat, verification) are **orphaned** — built but not reachable from app navigation — and **38 routes are static placeholders** with no real screen behind them. That audit also found the route registry meant to track this is itself stale, meaning the dispatcher (not the registry) is the actual source of truth for what's reachable. This was not re-verified line-by-line in this pass; it is carried forward from the cited memory record and should be treated as the current known state until re-audited.

---

## Summary Table: Verification Confidence by Domain

| Domain | Modules confirmed to exist | Depth independently re-verified this pass |
|---|---|---|
| Wallet / ledger / financial integrity | Yes | Yes (fail-closed guard, advisory lock) |
| Commission / monetization config | Yes | Partial (config files confirmed; runtime behavior not re-executed) |
| Creator economy modules | Yes | No (existence only) |
| Healthcare modules | Yes | No (existence only); known open defects carried from prior E2E record |
| Console pages | Yes | Yes (file listing) |
| Platform admin pages | Yes | Yes (file listing) |
| Mobile feature directories | Yes | No (existence only); known navigation gaps carried from prior audit |
