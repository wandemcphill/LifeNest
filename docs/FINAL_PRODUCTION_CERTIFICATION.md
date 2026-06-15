# LifeNest — Final Production Certification

**Thread:** AM — Final Production Certification (Read-Only Forensic Audit)
**Date:** 2026-06-12
**Mode:** READ-ONLY. No code, tests, schema, config, or deployment was modified.
**Authority:** Source code in `LifeNestOmegaMerged`. Prior certification reports were treated as *claims to disprove*, not evidence.
**Independent verification performed this audit:**
- `npm --workspace apps/api run typecheck` → **0 errors**
- `node scripts/run-api-direct-tests.mjs` (≡ `check:api:direct`) → **255 tests, 255 pass, 0 fail**

Every PASS/FAIL below is grounded in a cited source location that was read directly.

---

## SECTION 1 — WALLET AUTHORITY CERTIFICATION

The balance authority is a real injected abstraction: `WalletService` receives an optional `WALLET_DURABLE_BALANCE_STORE` (`wallet.service.ts:299`), bound in production to `PrismaWalletDurableBalanceStore` by `wallet.module.ts` when Prisma is present. Every balance-moving path (`settlePayment`, `recordCredit`, `recordDebit`, `requestPayout`) funnels through one private `appendDurable()` helper (`wallet.service.ts:326-383`) which delegates the balance *decision* to the store.

| # | Item | Verdict | Evidence |
|---|------|---------|----------|
| 1 | Balance authority truly DB-authoritative | **PASS*** | `appendDurable` calls `durableStore.applyMutation` (`wallet.service.ts:355`); the Prisma store reads/writes `Wallet.availableBalance`+`balanceVersion` inside `$transaction`. *Conditional on store being bound (prod requires `DATABASE_URL`); otherwise legacy in-memory fallback for single instance. |
| 2 | `balanceVersion` actually used | **PASS** | Schema field present (`schema.prisma` Wallet model); read + incremented per commit (`wallet-durable-balance-store.ts:290,304,314`). |
| 3 | Compare-and-swap real | **PASS** | `newVersion = version + 1` written with new balance under the held lock (`wallet-durable-balance-store.ts:304-322`). |
| 4 | Advisory locks real | **PASS** | `SELECT pg_advisory_xact_lock(hashtext($1))` on the wallet key inside the transaction (`wallet-durable-balance-store.ts:276`). |
| 5 | Two instances mutate same wallet safely | **PASS*** | Transaction-scoped advisory lock serializes cross-instance; verified behaviorally by `wallet-multi-instance.spec.ts` and structurally by `wallet-durable-balance-prisma-binding.spec.ts`. *Live-Postgres soak still pending. |
| 6 | Payout authorization can double-spend | **PASS (cannot)** | Payout reserves via durable atomic check-and-debit (`wallet.service.ts:1015-1020`); race test confirms exactly one of two concurrent payouts funds (`wallet-multi-instance.spec.ts`). |
| 7 | Concurrent withdrawals overspend | **PASS (cannot)** | Non-negativity enforced at the authority — debit that would go negative is rejected `insufficient_funds`, no state mutation (`wallet-durable-balance-store.ts:294-302`). |
| 8 | Mutation journal durable | **PASS** | `WalletBalanceMutation` table written in the same transaction (`wallet-durable-balance-store.ts:323-332`; migration `20260612090000_wallet_balance_authority`). |
| 9 | Business keys unique & enforced | **PASS** | `@unique` on `WalletBalanceMutation.businessKey`; deterministic key = `accountId\|accountType\|direction\|currency\|reason\|reference` (`wallet.service.ts:2734-2750`). |
| 10 | Replay protection survives restart | **PASS** | Replay is decided by the DB marker row, not memory: applied businessKey returns recorded result `replayed:true` (`wallet-durable-balance-store.ts:262-272`); verified by the binding spec + the multi-instance restart test. |

**Section 1 verdict: PASS (10/10)**, single standing condition: a live-Postgres 2-instance soak before raising real traffic (the Prisma binding is currently proven against a faithful fake client + the in-memory reference model, not a live DB).

---

## SECTION 2 — SUBSCRIPTION CERTIFICATION

`SubscriptionService` is fully store-backed (`subscription-durable-store.ts`), bound to `PrismaSubscriptionDurableStore` in production (`subscriptions.module.ts`). A repo grep confirms **no residual `this.subscriptions` Map** — all five methods are async store calls.

| # | Item | Verdict | Proof |
|---|------|---------|-------|
| 1 | Data survives restart | **PASS** | `subscriptions.durability.spec.ts`: a fresh service instance over the same store reads prior rows. |
| 2 | Survives multi-instance | **PASS** | Same spec: row created on node A visible to node B. |
| 3 | Revenue survives restart | **PASS** | Same spec: revenue aggregates correct from a restarted instance (gross 14000 / platform 5600 / creator 8400). |
| 4 | Cancel/revoke multi-instance | **PASS** | Cancel on node B revokes access observed on node A. |
| 5 | No in-memory-only authority | **PASS** | Grep: zero `this.subscriptions`; all reads/writes via `this.store` (`subscription.service.ts`). |
| 6 | Authorization enforced | **PASS** | `assertActor` + per-method scoping (`subscription.service.ts:300-318`); `subscriptions.authorization.spec.ts` 8 tests. |
| 7 | User cannot read another's subs | **PASS** | `resolveListScope` throws on foreign `userId`; BOLA test passes. |
| 8 | Creator cannot read another's revenue | **PASS** | `revenueSummary` forces non-admin to own id; cross-creator test rejected. |
| 9 | Admin override works | **PASS** | Admin path tests for create/list/cancel/revenue pass. |
| 10 | JWT identity authoritative | **PASS** | Controller passes `@CurrentUser()` only; body `userId` spoofing rejected. |

**Section 2 verdict: PASS (10/10).** Caveats (not failures): the `Subscription` data-migration (`20260612091000_subscription_durability`) has **not been run against a live DB**; and **no renewal/expiry engine** exists (`status` only changes on explicit cancel — `renewsAt` is recorded but never enforced).

---

## SECTION 3 — PAYMENT CERTIFICATION (current source reality)

| # | Question | Answer | Proof |
|---|----------|--------|-------|
| 1 | Payment status DB-authoritative | **PARTIAL** | Transactions live in an in-memory `Map` mirrored to Prisma + rehydrated (`payment.service.ts:326,437,1995`). The *settlement-integrity* layer (webhook idempotency, wallet split) IS DB-authoritative; the raw status record is memory-primary/DB-mirrored. → **YELLOW**. |
| 2 | Webhook replay → duplicate settlement | **PASS (cannot)** | DB-leased webhook inbox claim serializes processing (`payment.service.ts:943-1099`); settlement additionally guarded by wallet businessKey. |
| 3 | Provider replay → duplicate credit | **PASS (cannot)** | `settlePayment` keyed by `reference` in `settlements` map + durable wallet businessKey idempotency (`wallet.service.ts:321-341,354`). |
| 4 | Refund replay → duplicate reversal | **PASS (cannot)** | `reverseSettlement` triple-guarded: in-memory result cache, businessKey ledger scan, durable businessKey marker (`wallet.service.ts:709-721`). |
| 5 | Chargeback replay → duplicate reversal | **PASS (cannot)** | Escrow path returns `alreadyRefunded` when status already `refunded`; only reverses from `released`; idempotencyKey `payment-reversal:{ref}:{status}` (`protected-transactions.service.ts:613-661`). |
| 6 | Payout execution real or stubbed | **MANUAL / NOT AUTOMATED** | No provider transfer/disbursement API exists (providers expose only `initialize`/`verify`/`createRefund`). Payout records a durable ledger reservation; marking `paid` *requires* an externally-supplied `providerReference` (`wallet.service.ts:1138-1139`). Disbursement is out-of-band by an admin. Not a fake stub, but not automated. → **YELLOW**. |
| 7 | Escrow release idempotent | **PASS** | Terminal-status block + per-escrow `releaseLocks` + idempotencyKey + durable attempt lookup `findReleaseAttemptByIdempotencyKey` (`protected-transactions.service.ts:513,782-864,2295`). |
| 8 | Escrow refund idempotent | **PASS** | `status==='refunded'` early-return guard (`:613`). |
| 9 | Shortfalls handled safely | **PASS** | `reverseSettlement` caps reversal at available balance, records `shortfallAmount`, emits `reversal.shortfall`, never drives balance negative (`wallet.service.ts:723-757`). |
| 10 | Money can be created accidentally | **PASS (low risk)** | Non-negativity enforced at the durable authority; reversals capped by shortfall logic. Minor note: shortfall is computed from the *in-memory* balance while the debit commits through the durable store — consistent after hydration, worth a live-DB check. |

**Section 3 verdict: SETTLEMENT INTEGRITY PASS; two YELLOW realities — payment-status is memory-primary/DB-mirrored, and creator payout *disbursement* is manual (no automated provider transfer; provider `createRefund` is defined but never called — grep shows zero call sites outside the interface).**

---

## SECTION 4 — REALTIME CERTIFICATION

Cross-node transport is Redis pub/sub on channel `lifenest:realtime:events` (`realtime-event.service.ts:61,80-102`); when `REDIS_URL` is absent the publisher/subscriber are simply not created and `publishRedis` early-returns — graceful single-node degradation, no crash.

| Domain | Score /10 | Basis |
|--------|-----------|-------|
| Notification delivery path | 9 | Scoped socket fanout (`scopesFor`: domain/user/room/aggregate) + durable inbox. |
| Realtime recovery path | 8 | `realtime:recover` replays by `sinceSequence`/`lastEventId` (`realtime.gateway.ts:90-114`). |
| Duplicate suppression | 9 | `handleRedisEvent` drops self-origin (`nodeId`) and seen ids (`eventsById.has`) (`realtime-event.service.ts:295-303`). |
| Offline recovery | 8 | Durable `inAppNotification` inbox covers persistent state; realtime replay buffer is in-memory per node. |
| Multi-node fanout | 9 | Redis pub/sub re-emits to local sockets on every node. |
| Redis dependency | 8 | Hard dependency for cross-node; declared in `render.yaml` (keyvalue, noeviction). |
| Behavior when Redis absent | 8 | Degrades to single-node; no exceptions thrown. |
| Behavior on WS disconnect | 8 | Client re-subscribes + `realtime:recover`. |
| Recovery correctness | 8 | Sequence-ordered, dedup-guarded replay. |
| Event durability | 7 | Notification state durable in Postgres; the realtime event buffer itself is in-memory (acceptable — DB inbox is the durable source). |

**Section 4 average: ~8.2/10 — GREEN with Redis present.**

---

## SECTION 5 — NOTIFICATION CERTIFICATION

Stated product decision: in-app only; no email/SMS/OTP/FCM/APNS/third-party push. **Source largely honors this in practice, but vestigial contradicting code remains.**

| # | Check | Finding |
|---|-------|---------|
| 1 | Remaining email dependency | **NONE ACTIVE.** `email/email.service.ts` is a 9-line no-op stub (`{sent:true}`) with **zero call sites** (grep). Dead code. |
| 2 | Remaining SMS dependency | **NONE ACTIVE.** `sms/sms.service.ts` no-op stub (`{delivered:true}`), zero call sites. Dead code. |
| 3 | Remaining OTP dependency | **PRESENT BUT INERT.** `auth` has working, durable OTP (`otpChallenge` table, hashed code, expiry, attempt+rate limits — `auth.service.ts:400-465`). It is marked `optional:true` and has **no delivery channel** (code only returned as `devCode` outside production). Functionally undeliverable in prod. |
| 4 | Remaining FCM dependency | **VESTIGIAL.** `User.fcmToken` column exists (`schema.prisma:699`); never read for sending. No FCM client. |
| 5 | Remaining APNS dependency | **NONE.** |
| 6 | Remaining push-worker dependency | **VESTIGIAL.** `push/push.service.ts` and `workers/push-notification.worker.ts` are no-op stubs, zero call sites. |
| 7 | Inbox durable | **PASS.** `inAppNotification` table; create/list/count/update (`notification.repository.ts`). |
| 8 | Unread count durable | **PASS.** DB `count` (`notification.repository.ts:102`). |
| 9 | Multi-device sync correct | **PASS.** Inbox keyed by `userId` in Postgres → every device sees identical state. |
| 10 | Notification state restart-safe | **PASS.** All state in Postgres; realtime is a delivery accelerant, not the store. |

**Section 5 verdict: durable in-app notification system is PASS (10/10 on durability).** Truthfulness gap: dead email/SMS/push stub files, an inert optional OTP path, and an unused `fcmToken` column remain in the tree and should be removed to match the stated "no external notifications" decision. None are wired, so none are active risks.

---

## SECTION 6 — ADMIN TRUTHFULNESS AUDIT

The admin app ships a `MockDataBanner` component and a dashboard readiness classifier (`'live' | 'static' | 'not_wired'`, `pages/index.tsx:3`). Every static page renders the banner; the dashboard cards classify accurately.

| Admin page | Real / Demo | Data source | Visibly labeled? | Dashboard card |
|------------|-------------|-------------|------------------|----------------|
| Protected Transactions | **REAL** | `fetchProtectedTransactions`/`fetchEscrow*` API | n/a (live) | `live` ✅ |
| Moderation Queue (+ clinician/crisis/quarantine sub-views) | **REAL** | `fetchModerationCases` API | n/a | `live` ✅ |
| Ops Observability | **REAL** | `fetchObservability*` API | n/a | `live` ✅ |
| Visit Safety / Escrow Disputes | **REAL** | escrow API | n/a | `live` ✅ |
| Revenue | **DEMO** | static `platformRevenue` (12M/7M/5M) | **Yes** — MockDataBanner + "static placeholders, not derived from the wallet ledger" | `static` ✅ |
| Reports | **DEMO** | `ReportsService` sample | **Yes** — banner | `static` ✅ |
| Hospitals | **DEMO** | `hospitalApprovals` sample | **Yes** — banner | `static` ✅ |
| Active Rooms | **DEMO** | `liveRooms` sample | **Yes** — banner (`rooms/index.tsx:25`) | `static` ✅ |
| Support Escalations | **DEMO** | `EscalationSystem` sample | **Yes** — banner | `static` ✅ |
| Pending Verifications | **DEMO** | `pendingProfessionals` sample | **Yes** — banner | `static` ✅ |

- Which are real: **5 surfaces (protected-tx, moderation, observability, visit-safety, escrow-disputes).**
- Which remain demo: **6 (revenue, reports, hospitals, rooms, support-escalations, verifications).**
- All demo pages visibly labeled: **YES.**
- Any fabricated metric unlabeled: **NONE FOUND.**
- Cards accurately classify pages: **YES** (verified card-by-card against each page's import).

**Section 6 verdict: TRUTHFUL.** The earlier "unlabeled hardcoded revenue" risk is closed — Revenue now carries an explicit MockDataBanner and a `static` dashboard tag.

---

## SECTION 7 — STAGING READINESS

Reviewed: `render.yaml`, `apps/api/src/common/runtime/runtime-env.ts`, migrations dir, Prisma config, Redis/storage/LiveKit/provider env wiring.

Key control: `validateRuntimeEnvironment()` runs at boot for both `main.ts:14` and the worker entrypoint, and **fails closed** in `certification | production | staging` (`runtime-env.ts:139-144`) when any critical secret is missing — including `PAYSTACK_WEBHOOK_SECRET` / `KORAPAY_WEBHOOK_SECRET`, `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `ENCRYPTION_KEY`. This closes the historic "unsigned webhook accepted when secret unset" risk at the deployment boundary: the API cannot boot in staging without the webhook secrets present.

`render.yaml` provisions: Postgres 16, Redis (keyvalue, `noeviction`), 2× API (`/api/ready` health check, `preDeploy` Prisma migrate, `autoDeployTrigger: checksPass`), 2× worker, 1× scheduler. Payment/LiveKit secrets are `sync:false` (operator must supply).

| Component | Classification | Rationale |
|-----------|----------------|-----------|
| API | **GREEN** | Fail-closed env validation, health check, migrations on predeploy, typecheck+255 tests green. |
| Mobile | **YELLOW** | Real `ApiClient`-wired, but feature breadth > finished-screen depth; completeness not independently re-verified this audit. |
| Admin | **GREEN** | Truthful; live surfaces real, demo surfaces labeled. |
| Payments | **YELLOW** | Settlement durable+idempotent; but disbursement is manual and provider `createRefund` is unwired; status is memory-primary/DB-mirrored. |
| Wallet | **YELLOW** | Durable authority correct and bound in prod, but **no live-Postgres multi-instance soak yet**. |
| Realtime | **GREEN** | Redis provisioned; dedup + recovery present; graceful degradation. |
| Notifications | **GREEN** | Durable in-app inbox, unread count, multi-device, restart-safe. |
| Storage | **YELLOW** | R2 configured; secrets `sync:false` must be set; signed-URL TTLs bounded. Fails closed without config but unproven in staging. |
| Database | **GREEN** | Postgres 16, migrations present, predeploy migrate step. |
| Redis | **GREEN** | Provisioned, `noeviction`, used for rate-limit + realtime + queues. |
| LiveKit | **YELLOW** | Secrets `sync:false`; service fails closed without config (verified by test "secure room media token service fails closed without LiveKit configuration"); unconfigured by default. |
| Deploy pipeline | **GREEN** | `checksPass` gate, deterministic build/start/predeploy commands, bounded shutdown delays. |

**Can LifeNest safely enter staging today?** — **YES**, contingent on operators supplying the `sync:false` secrets (payment, LiveKit, R2). The boot-time validator guarantees a misconfigured deploy refuses to start rather than running insecurely.

---

## SECTION 8 — PRODUCTION READINESS SCORE

| Category | Score /10 | Note |
|----------|-----------|------|
| Security | 8.5 | Global JWT guard, fail-closed env, BOLA/IDOR closed, HMAC webhooks. −: optional OTP undeliverable, dead stubs. |
| Financial integrity | 8.0 | Idempotent settlement/reversal; manual disbursement; status memory-primary. |
| Wallet integrity | 9.0 | Advisory-lock + CAS + durable journal; −1 for pending live soak. |
| Subscription integrity | 8.5 | Durable + authorized; −: data migration unrun, no renewal engine. |
| Realtime | 8.5 | Multi-node fanout, dedup, recovery; in-memory replay buffer. |
| Notifications | 8.5 | Durable in-app; −: vestigial external stubs remain. |
| Mobile completeness | 6.5 | Wired but uneven feature depth; unverified screens. |
| Admin completeness | 8.0 | Truthful; 6 of 11 surfaces still demo. |
| Operational readiness | 8.5 | Health checks, fail-closed boot, observability/audit/outbox. |
| Deploy readiness | 8.5 | render.yaml complete; secrets must be supplied. |

**OVERALL SCORE: 82.5 / 100**

---

## SECTION 9 — FINAL EXECUTIVE VERDICT

### Verdict: **2 — READY FOR STAGING**

Rationale: the financial core (wallet authority, settlement/reversal idempotency, escrow) is genuinely durable and DB-authoritative from source — not merely claimed; authorization holds; admin is truthful; the deploy refuses to boot misconfigured. It is **not yet production** because creator payout disbursement is manual, the wallet/subscription durability work has not been soaked against a live multi-instance Postgres, and mobile completeness is unproven. These are staging-appropriate open items.

### Top 10 Remaining Blockers (to reach production)
1. **No automated payout disbursement** — provider transfer API unintegrated; payouts marked paid out-of-band.
2. **Live-Postgres multi-instance soak not done** for the wallet durable authority (CAS/advisory-lock proven only vs. fake client + in-memory model).
3. **Subscription data migration (`20260612091000`) unrun** against a real database snapshot.
4. **No subscription renewal/expiry engine** — `renewsAt` recorded but never enforced; access stays `active` indefinitely.
5. **Payment status is memory-primary/DB-mirrored**, not DB-authoritative — promote Postgres to source of truth.
6. **Provider `createRefund` defined but never called** — customer-facing refunds are internal ledger reversals only.
7. **Inert OTP path** ships without a delivery channel — either remove or wire (contradicts "no OTP").
8. **Dead notification stubs** (email/SMS/push services + worker + `fcmToken`) contradict the stated product decision; remove.
9. **Mobile screen completeness unverified** — breadth of feature folders exceeds finished, navigable screens.
10. **Secret-dependent components** (LiveKit/R2/providers) unproven in a real staging run; validate end-to-end once secrets are set.

### Top 10 Strongest Assets
1. **Durable wallet balance authority** — advisory lock + version CAS + mutation journal, fail-closed without a transactional client.
2. **Deterministic businessKey idempotency** enforced by a unique DB constraint, restart-safe.
3. **DB-leased webhook inbox** preventing duplicate settlement across instances.
4. **Multi-layer reversal/escrow idempotency** (terminal-status guards + idempotency keys + durable attempts).
5. **Fail-closed boot-time env validation** in staging/prod — misconfiguration cannot run insecurely.
6. **Closed BOLA/IDOR on subscriptions** with JWT-authoritative identity, test-proven.
7. **Durable, multi-device, restart-safe in-app notification inbox.**
8. **Truthful admin** with accurate live/static classification and visible mock-data banners.
9. **Multi-node realtime** with dedup + sequence-based recovery and graceful Redis-absent degradation.
10. **Clean quality gates** — 255/255 direct tests pass, typecheck clean, structured audit/outbox/observability throughout.

---

*End of forensic certification. No code, tests, schema, config, or deployment were modified in producing this report.*
