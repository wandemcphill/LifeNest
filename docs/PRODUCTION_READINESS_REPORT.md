# LifeNest Production Readiness Report

**Branch:** `feat/remediation-email-push-treasury`
**Baseline (sprint start):** `aeb526b`
**Head (sprint end):** `c48f740`
**Scope:** Production-hardening sprint — hospital persistence, treasury/payout
verification, push end-to-end verification, email production readiness.

> Excluded from this sprint by instruction (untracked, not committed):
> `apps/api/test/coin-durability-proof.spec.ts`,
> `docs/agent-handoff-service-validation.md`.

---

## 1. Completed remediations

### Phase A — Hospital persistence (commit `8cde897`)
The hospital directory was backed by an in-process `Map` that was lost on every
restart/redeploy. It is now durably persisted in Postgres.

- New Prisma model `HospitalDirectoryEntry` + migration
  `20260623120000_hospital_directory_entry` (registration/verification
  lifecycle: `services`, `verificationStatus`, `status`, timestamps;
  `(verificationStatus, createdAt)` index).
- Extracted a decorator-free `HospitalDirectoryStore` core
  (`hospital-directory.core.ts`) holding the state machine + a synchronous
  in-memory read model + a write-through `persist` hook.
  `HospitalDirectoryService` is now a thin wrapper that **hydrates from the
  table on boot** (`onModuleInit`) and **write-through-persists every mutation**
  (`upsert` keyed by id). The read API stays synchronous, so existing
  `medical-search` / `discovery` consumers and their suites are unchanged.
- Controller contracts (`admin/hospitals` + `medical`) and admin-UI behaviour
  are preserved (no controller changes required).
- Tests (`apps/api/test/hospital-directory.spec.ts`, 11 cases): registration,
  approval (with review gate), rejection + re-application, suspension +
  reinstatement, list filtering, write-through persistence, and
  restart/hydrate durability.

### Phase B — Treasury / payout verification (commit `7eb3d0e`)
Traced and verified the complete payout path; no mock/fake disbursement exists.

```
Admin UI
  → PaymentsController  (POST /payments/payouts/execute,
                         POST /payments/payouts/:id/retry,
                         POST /payments/platform-payouts)        [admin/role-guarded]
  → PayoutService.executePayout / PlatformPayoutService.withdraw
  → WalletService.requestPayout         (atomic debit; single reservation)
  → PaymentProviderRegistry.executeWithFailover
  → KorapayProvider.disburse()          (POST {KORAPAY_BASE_URL}/api/v1/transactions/disburse)
  → wallet.transitionPayout(paid|failed) + durable PlatformPayout record
  → provider webhook finalisation (idempotent per eventId)
```

- **Korapay is really invoked.** `KorapayProvider.disburse()` performs a live
  bearer-authenticated HTTP POST to `/api/v1/transactions/disburse` with the
  payout id as the provider idempotency key (`payout:<id>`), a `bank_account`
  destination, normalized currency, and amount.
- Idempotency / integrity invariants confirmed in code: a single authoritative
  wallet debit; transient provider errors leave the payout in `processing`
  (debit intact, retryable); only a definitive provider `failed` (or failed
  webhook) reverses the debit; payouts cannot be marked `paid` without a
  provider reference.
- Added tests: `KorapayProvider.disburse()` HTTP contract + rejection handling
  (`payment-provider-integration.spec.ts`), and an end-to-end
  `PayoutService` run against a **real** `KorapayProvider` (only `fetch` faked)
  proving debit → live disburse → paid (`payout-automation.spec.ts`).

### Phase C — Push end-to-end verification (commit `5a19f93`)
Traced creation → queue → worker → FCM; confirmed no fabricated delivery.

```
NotificationService.enqueueDurable
  → persists InAppNotification + enqueues `push-notifications` job
  → BullMQ → worker-entrypoint
  → LIFENEST_QUEUE_PROCESSORS['push-notifications']
  → deliverPushNotification(createProductionPushDeliveryDeps(), payload)
  → FcmService.sendToTokens()  (real FCM multicast; sendEachForMulticast)
  → durable NotificationDelivery row + InAppNotification status update
```

- **No fabricated "delivered".** The processor returns FCM's real status. When
  Firebase credentials are absent it reports `provider_not_configured`
  (non-retryable) instead of a fake success.
- **Invalid token cleanup is real:** `FcmService.sendToTokens` detects
  `invalid-registration-token` / `registration-token-not-registered` and
  **deletes** those tokens via `DeviceTokenRepository.removeTokens`.
- **Records persist:** delivery writes a `NotificationDelivery` audit row and
  reflects terminal state on the source `InAppNotification`.
- Fixed a stale test that still asserted the removed fake `lifenest-in-app`
  delivery (`queue-domain-jobs.spec.ts`).
- Added `fcm-delivery.spec.ts` (invalid-token cleanup, successful-delivery
  logging, transient failures never remove tokens, unconfigured provider,
  caught multicast throw → retryable). Existing
  `push-notification-delivery.spec.ts` continues to cover the delivery core.

### Phase D — Email production readiness (commit `c48f740`)
```
AuthService → EmailService.send{Verification,PasswordReset,Welcome}Email
  → dispatch: persist EmailDelivery row + enqueue `email` job
  → email worker → deliverEmail → createEmailProvider().send
```

- Verified all three transactional emails (verification, password reset,
  welcome) and their template rendering (existing `email-system.spec.ts`).
- **Provider fallback confirmed:** `createEmailProvider` selects by precedence
  **Resend → AWS SES → Postmark → Noop**; the Noop fallback reports
  `accepted: false` and never fabricates a send.
- **Queue-failure fallback:** if enqueue fails, `dispatch` falls back to inline
  delivery so verification/reset are never silently dropped.
- Added `email-production-readiness.spec.ts` (provider precedence, the three
  emails' persist+enqueue wiring, and the inline-delivery fallback).

### Cross-cutting — unified test runner (commit `5a19f93`)
`scripts/run-api-direct-tests.mjs` previously aborted the entire compile (TS5097)
whenever a native strip-types spec (`.ts` import specifiers) was present, which
**silently skipped the whole tsc-style backend suite** in `check:api:direct`.
The runner now partitions specs and runs both dialects (native `node --test`
strip-types specs and tsc-compiled `import = require` specs).

---

## 2. Test status

Run: `node scripts/run-api-direct-tests.mjs` (or `npm run check:api:direct`).

- Compiled (tsc-style) backend specs: **0 failures**.
- Native strip-types specs (email, push, hospital): **30/30 pass**.
- Typecheck: `npm run typecheck` clean after every phase.

> Note: the unified runner collects **all** `*.spec.ts` under `apps/api/test/`.
> In CI (fresh checkout) the excluded `coin-durability-proof.spec.ts` is absent.
> Locally it should remain excluded per sprint instruction.

---

## 3. Remaining risks

| Risk | Severity | Notes |
|------|----------|-------|
| FCM / payment / email integrations are verified with a faked transport (injected `fetch` / fake messaging), not against live third-party sandboxes. | Medium | Live smoke against Korapay/Resend/FCM sandboxes is still recommended pre-cutover (see the Render-shell validation in the excluded handoff doc). |
| Push delivery requires `FIREBASE_*` credentials; if unset the worker returns `provider_not_configured` (correctly, no fabrication) and **no push is sent**. | Medium | Set the three `FIREBASE_*` vars before relying on push. |
| `HospitalDirectoryService` is instantiated by both `HospitalsModule` and `MedicalModule`; each keeps its own in-memory read model hydrated from the shared table. Writes in one instance are not reflected in the other until its next boot/hydrate. | Low | Both are durable (same table); cross-instance staleness is bounded by process lifetime. Consider a single shared provider if real-time cross-module consistency is needed. |
| Provider failover is single-attempt per provider with a consecutive-failure circuit; no automated retry queue for a fully-down provider beyond BullMQ job retry. | Low | Acceptable; webhooks finalise late successes idempotently. |
| `.env.render.example` was missing required keys (now added — see §4). render.yaml must also be updated to provision them. | Low | Verify `render.yaml` `sync:false` entries exist for the new secrets. |

---

## 4. Required Render environment variables

Reference: `.env.render.example` (updated this sprint to add `DIRECT_URL`, the
payment toggles/base URL, and the `FIREBASE_*` push block).

**Infrastructure / runtime**
- `DATABASE_URL` — pooled Postgres connection (Prisma runtime).
- `DIRECT_URL` — **direct** (non-pooled, 5432) Postgres connection; required by
  the datasource `directUrl` for `prisma migrate deploy`.
- `REDIS_URL`, `BULLMQ_PREFIX`, `LIFENEST_QUEUE_RUNTIME_ROLE`
  (`api` | `worker` | `worker,scheduler`), `NODE_ENV`, `PORT`,
  `WORKER_HEALTH_PORT`.
- `JWT_SECRET`, `ENCRYPTION_KEY_ID`, `ENCRYPTION_KEY`, CORS/origin vars.

**Payments / treasury**
- `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`,
  `KORAPAY_SECRET_KEY`, `KORAPAY_WEBHOOK_SECRET`.
- `KORAPAY_BASE_URL` (default `https://api.korapay.com/merchant`).
- `DEFAULT_PROVIDER`, `PAYSTACK_ENABLED`, `KORAPAY_ENABLED`, `AUTO_FAILOVER`.

**Push (FCM)**
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
  (keep literal `\n` escapes), `PUSH_NOTIFICATIONS_CONCURRENCY`.

**Email (configure exactly one provider; precedence Resend → SES → Postmark)**
- `EMAIL_FROM`, `APP_PUBLIC_URL`,
- `RESEND_API_KEY` **or** (`AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`,
  `AWS_SES_REGION`) **or** `POSTMARK_SERVER_TOKEN`,
- `EMAIL_VERIFICATION_TTL_MS`, `PASSWORD_RESET_TTL_MS`, `EMAIL_QUEUE_CONCURRENCY`.

---

## 5. Required migrations

Apply all pending Prisma migrations (36 total). The migration introduced this
sprint:

- `20260623120000_hospital_directory_entry` — creates `HospitalDirectoryEntry`.

Other migrations relevant to the remediated surfaces (already present):
- `20260622120000_notifications_email_delivery` (email + notification delivery
  tables),
- `20260622140000_support_escalations`.

Deploy command (from `package.json`):
```
npm run render:predeploy:prisma
# = verify-subscription-migration + prisma validate + prisma migrate deploy
```

---

## 6. Deployment sequence

1. **Set env vars** (§4) for each Render service (api, worker, scheduler).
   Ensure `DIRECT_URL` and `FIREBASE_*` are present.
2. **Build:** `npm run render:build:api`
   (`npm ci` → `prisma generate` → `tsc` build).
3. **Pre-deploy / migrate:** `npm run render:predeploy:prisma`
   (validates schema and runs `prisma migrate deploy` against `DIRECT_URL`).
   Migrations are additive (new table only) — safe to run before the new code
   serves traffic.
4. **Start API:** `npm run render:start:api`
   (role `api` — produces jobs, serves HTTP).
5. **Start worker / scheduler:** `npm run render:start:worker`
   (role `worker,scheduler` — consumes email/push/domain queues).
6. **Post-deploy smoke:** register a hospital and confirm it survives a restart;
   trigger a test payout against the Korapay sandbox; send a verification email;
   send a push to a registered device. Confirm `provider_not_configured` does
   **not** appear once `FIREBASE_*` is set.

---

## 7. Rollback sequence

1. **Code:** redeploy the prior image / revert the branch to `aeb526b`. The new
   code is backward-compatible with the pre-existing tables.
2. **Schema:** the only new object is the additive `HospitalDirectoryEntry`
   table. Rolling back the code does **not** require dropping it (the old code
   simply ignores it). If a full schema revert is required, drop the table:
   ```sql
   DROP TABLE IF EXISTS "HospitalDirectoryEntry";
   ```
   Rolling back to the in-memory implementation loses durably-stored hospitals;
   prefer leaving the table in place.
3. **Queues:** drain or pause `email` / `push-notifications` workers before a
   code rollback to avoid processing jobs with mismatched payload expectations;
   in-flight jobs are idempotent (dedupe keys / provider idempotency references)
   and safe to retry after rollback.
4. **Secrets:** no secret rotation is required to roll back. Disabling a payment
   provider can be done at runtime via `PAYSTACK_ENABLED` / `KORAPAY_ENABLED`
   without redeploying.

---

## 8. Verification checklist

- [ ] `npm run typecheck` is clean.
- [ ] `npm run check:api:direct` runs both spec dialects with 0 failures.
- [ ] `prisma migrate deploy` applied `20260623120000_hospital_directory_entry`.
- [ ] `DIRECT_URL` and `FIREBASE_*` set in Render (api + worker).
- [ ] Hospital registered via admin UI persists across a worker/API restart.
- [ ] Payout to Korapay sandbox hits `/api/v1/transactions/disburse` and
      transitions the wallet payout to `paid`; duplicate webhook is a no-op.
- [ ] Verification, password-reset, and welcome emails enqueue and deliver via
      the configured provider (Resend/SES/Postmark); Noop never appears in prod.
- [ ] Push to a registered device delivers via FCM; an invalid token is removed
      from the device-token table; no `provider_not_configured` once configured.
- [ ] Webhook signature verification rejects forged payment webhooks.
