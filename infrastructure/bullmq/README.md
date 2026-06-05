# BullMQ Worker Bootstrap

This directory documents the Phase 1 queue runtime for LifeNest. The worker entrypoint is source-safe bootstrap scaffolding: it connects BullMQ workers for the reserved queues, validates payload contracts, exposes readiness checks, and leaves all Phase 2 media/replay/domain mutations unimplemented.

Queues registered by `apps/api/src/modules/redis/worker-entrypoint.ts`:

- `replay-processing`
- `media-transcoding`
- `push-notifications`
- `moderation-events`

## Local Run

Start Redis, then run:

```sh
npm run worker:bullmq
```

The root script builds `apps/api` and runs `apps/api/dist/modules/redis/worker-entrypoint.js`.

Useful environment variables:

- `REDIS_URL`, default `redis://localhost:6379`
- `BULLMQ_PREFIX`, default `lifenest`
- `WORKER_HEALTH_PORT`, default `3001`
- Per-queue concurrency: `REPLAY_PROCESSING_CONCURRENCY`, `MEDIA_TRANSCODING_CONCURRENCY`, `PUSH_NOTIFICATIONS_CONCURRENCY`, `MODERATION_EVENTS_CONCURRENCY`

Readiness endpoints:

- `GET /healthz`: process is alive
- `GET /readyz`: BullMQ workers and queue event listeners are connected to Redis

## Phase 1 Boundaries

The placeholder processors only validate queue payloads and return a structured `QueueProcessorResult` with `validated_placeholder` status. The result includes payload validation output, a payload-derived idempotency descriptor, a dead-letter descriptor, and a metrics surface. They do not:

- transcode media
- generate replay artifacts
- write object storage manifests
- send provider push notifications
- execute AI moderation providers
- mutate domain terminal states

Promote concrete processors behind the same queue contracts in Phase 2.

Replay transition hardening remains `queued -> processing -> ready|failed`; terminal replay states cannot be restarted, and exhausted retry attempts must use the documented dead-letter behavior.

## Job Contract Requirements

Every queue entry promoted from topology to runtime must declare:

- job name
- payload schema
- idempotency key
- attempts
- backoff policy
- remove-on-complete and remove-on-fail policy
- terminal states
- dead-letter behavior
- producer surface
- worker surface
- emitted domain events

## Phase 1.5 Runtime Surfaces

The shared queue scaffolding now exposes source-level contracts without promoting real processors:

- Payload result typing: processors return `QueueProcessorResult<TPayload>` instead of an untyped object.
- DLQ naming convention: each queue reserves `{queue}.dead`, for example `media-transcoding.dead`.
- Idempotency surface: `queueIdempotency()` declares the payload-derived dedupe key and `dedupe_existing_job` strategy.
- Metrics surface: `queueMetricsSurface()` reserves validation, failure, and DLQ counters plus validation latency histograms.
- Runtime discovery: `QueueRegistryService.describeRuntimeSurfaces()` lists queue idempotency, DLQ, metrics, and processor result contracts.
