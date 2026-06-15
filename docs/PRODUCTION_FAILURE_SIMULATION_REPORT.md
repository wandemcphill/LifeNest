# LifeNest Production Failure Simulation Report

Date: 2026-06-12

Verdict: NOT APPROVED

Scope: source-driven and local command-driven failure rehearsal. Live infrastructure mutation was not executed because Docker CLI, live Postgres, live Redis, Cloudflare R2 credentials, and LiveKit credentials were unavailable in this environment.

## Execution Evidence

| Rehearsal Step | Result |
| --- | --- |
| API direct failure/concurrency tests | PASS: 259 passed, 0 failed. |
| Infra static config check | PASS. |
| Runtime env example check | PASS. |
| Production hardening source check | PASS. |
| Backup/restore check | PASS with live restore skipped. |
| Compose config | SKIPPED: Docker CLI unavailable. |
| Docker build | SKIPPED: Docker CLI unavailable. |
| Mobile analyze | FAIL: 60 analyzer issues. |
| Mobile tests | FAIL: 183 passed, 44 failed. |

## Infrastructure Failure Simulation

| Scenario | Result | Observed/Source Behavior | Approval Impact |
| --- | --- | --- | --- |
| Redis unavailable | PARTIAL | API readiness checks Redis and BullMQ through `QueueRegistryService`; worker readiness waits on BullMQ worker/events. Runtime requires `REDIS_URL`. | Must be live-tested before production because Redis outage behavior was not observed against a running stack. |
| Worker restart | PARTIAL | Worker installs crash handlers, has `/readyz`, closes workers/events on shutdown, and exits non-zero if it cannot become ready. | Source posture is acceptable, but real restart timing and job recovery were not exercised. |
| Scheduler restart | PASS source/direct | Direct specs passed distributed lease acquisition, contention, renewal, release, and enqueue failover. | Safe for controlled backend rehearsal; still needs live scheduler restart before full production. |
| API restart | PARTIAL | Direct specs passed durable hydration for clinical, moderation, wallet, subscriptions, notifications, and payments. API logs shutdown signals. | No live API restart was executed. |
| Database restart | PARTIAL | Durable hydration tests passed, readiness checks Postgres and Prisma migrations. | No live DB restart or restore was executed. |

## Financial Failure Simulation

| Scenario | Result | Evidence |
| --- | --- | --- |
| Duplicate webhook | PASS | Direct specs passed duplicate paid webhook retry and webhook inbox idempotency. |
| Replay attack | PASS | Refresh-token replay rejects and revokes replacement session family; wallet business-key replay does not double-apply. |
| Double payout | PASS | Direct spec passed: two simultaneous payouts race with exactly one funded and the other rejected for insufficient funds. |
| Double settlement | PASS with operational watch | Durable business-key duplicate settlement rows are prevented after state loss. Reconciliation tests also intentionally detect durable balance drift, so reconciliation must run operationally. |
| Double release | PASS | Escrow release validates PIN, settles once, blocks stale release states, and cross-worker release-pending prevents duplicate settlement. |
| Concurrent wallet mutation | PASS | Durable balance authority serializes credits/debits/payouts with advisory lock/CAS semantics in source and direct concurrency specs. |

## Realtime Failure Simulation

| Scenario | Result | Evidence |
| --- | --- | --- |
| Lost websocket connection | PASS direct | `realtime:recover` returns scoped events after sequence/event ID and authoritative refresh targets. |
| Redis outage | PARTIAL | Redis pub/sub connection failure is swallowed for realtime publisher/subscriber setup; local memory still works, but cross-node fanout would degrade. No live Redis outage was run. |
| Duplicate event publication | PASS direct | Realtime event service dedupes by idempotency key and ignores duplicate Redis events by event ID/node ID. |
| Revoked websocket session | PASS direct | Gateway revalidates cached socket user against refresh token and device session before operations. |
| Overbroad subscription | PASS direct | Normal users cannot recover arbitrary domains or subscribe to unauthorized rooms. |

## Storage Failure Simulation

| Scenario | Result | Evidence |
| --- | --- | --- |
| Missing credentials | PASS | Runtime validation fails closed when `OBJECT_STORAGE_PROVIDER=cloudflare_r2` without access key, secret, endpoint, and buckets. |
| Upload failure | PASS direct | S3-compatible provider throws on non-OK object writes; media scan failure quarantines asset. |
| Download failure | PASS direct | Storage policy blocks unknown, quarantined, deleted, and unready public assets. |
| Quarantine/delete enforcement | PASS direct | Media pipeline direct specs passed quarantine, playback gating, manifest persistence, object writes, and delete enforcement. |
| Real R2 outage | NOT EXECUTED | No R2 credentials or live endpoint were available. |

## Worker and Queue Behavior

Source evidence:

- Queue names: `replay-processing`, `media-transcoding`, `push-notifications`, `moderation-events`, `protected-transaction-timeouts`, `visit-safety-no-checkout`, `healthcare-marketplace-ops`.
- Queue policy includes retries, exponential backoff, remove-on-complete/fail, and dead-letter retention.
- Worker publishes dead-letter jobs after retry exhaustion.
- Scheduler ownership is separated by runtime role and guarded by distributed leases.

Simulation status:

- Queue contract and scheduler lease direct specs passed.
- Live BullMQ failover was not executed because Redis/Docker were unavailable.

## Fatal Error and Alerting Behavior

Verified in source:

- API and worker install global crash handlers.
- Fatal startup/worker-not-ready errors emit structured logs and optional alert webhook payloads.
- Worker exits non-zero when it cannot reach ready state.

Blind spot:

- `ALERT_WEBHOOK_URL` is optional and no external alert sink was exercised.

## Mobile Failure Impact

Mobile is the largest release blocker found in this rehearsal.

Analyzer failed with:

- unused imports/fields,
- deprecated Flutter APIs,
- non-zero analyzer exit.

Tests failed with:

- app shell golden mismatches at tablet/desktop sizes,
- missing `FilledButton` target in awareness blood shell test,
- duplicate `Confirm booking` text in consultation flow test,
- `LifeNestSpark` calling `MediaQuery` before `initState` completion,
- Wave 5/Wave 6 shell expectation failures.

These are not infrastructure failures, but they block deployment approval because the required production validation commands fail.

## Failure Simulation Verdict

Backend failure behavior is substantially covered by source and direct tests, especially financial idempotency, wallet concurrency, escrow double-release protection, auth replay, storage policy, and scoped realtime recovery.

The platform still cannot be approved for production because the live infrastructure failure rehearsal did not run and mobile validation is red.
