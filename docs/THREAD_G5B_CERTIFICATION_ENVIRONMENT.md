# THREAD G5-B Certification Environment

Status: implemented, not locally executed because Docker is unavailable on this host.

## Purpose

This stack is a disposable distributed certification battlefield for LifeNest turbulence drills. It does not add product features, change escrow math, or change clinical UX.

It provisions real:

- Postgres
- Redis
- 2 API instances
- 2 worker instances
- 1 scheduler instance
- optional in-compose turbulence runner

## Topology

Compose file: `docker-compose.certification.yml`

Default host ports:

- Postgres: `127.0.0.1:55432`
- Redis: `127.0.0.1:56379`
- API A: `http://127.0.0.1:3401`
- API B: `http://127.0.0.1:3402`
- Worker A: `http://127.0.0.1:3501/readyz`
- Worker B: `http://127.0.0.1:3502/readyz`
- Scheduler: `http://127.0.0.1:3503/readyz`
- Nginx: `http://127.0.0.1:8098`

Runtime roles:

- API containers: `LIFENEST_QUEUE_RUNTIME_ROLE=api`
- Worker containers: `LIFENEST_QUEUE_RUNTIME_ROLE=worker`
- Scheduler container: `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler`

The stack uses isolated certification volumes and `BULLMQ_PREFIX=lifenest-certification`.

## Commands

Validate compose configuration:

```bash
npm run certify:g5b:config
```

Start the disposable topology:

```bash
npm run certify:g5b:up
```

Run host-orchestrated certification:

```bash
npm run certify:g5b
```

Run the optional compose-hosted turbulence runner:

```bash
npm run certify:g5b:runner
```

Tear down and delete disposable data:

```bash
npm run certify:g5b:down
```

## Runner Capabilities

`scripts/run-production-turbulence-certification.mjs` now supports:

- `--orchestrate-topology`
- `--topology-down`
- `--keep-topology`
- `--compose-file`
- `--compose-env-file`
- `--compose-project-name`
- `--no-build`
- `--artifacts-dir`
- `--api-urls`
- `--worker-ready-urls`
- `--scheduler-ready-urls`
- `--redis-restart-command`
- `--redis-interrupt-command`
- `--postgres-restart-command`

The runner checks:

- distributed topology readiness
- Redis connectivity
- BullMQ multi-worker duplicate suppression
- worker crash recovery
- DLQ poison-job recovery
- Redis restart recovery
- Redis interruption and delayed reconnect recovery
- Postgres connectivity
- Postgres restart recovery
- distributed lease contention
- outbox claim contention
- webhook inbox replay storms
- reconciliation durable readback
- API readiness
- worker readiness
- worker fail-closed behavior
- API restart readiness recovery
- worker restart readiness recovery
- scheduler restart readiness recovery
- live API webhook storm behavior
- correlation lineage source audit

## Artifacts

Artifacts are written under:

```text
artifacts/turbulence/<runId>/
```

Named reports include:

- `webhook-replay-report.json`
- `lease-contention-report.json`
- `worker-crash-recovery-report.json`
- `queue-replay-report.json`
- `reconciliation-verification-report.json`
- `startup-hydration-report.json`
- `dlq-recovery-report.json`
- `final-operational-certification-report.json`

The current top-level JSON report can be written with `--json`, for example:

```text
artifacts/turbulence/g5b-live-current.json
```

## Local Verification Result

On this host, `docker` is not available on PATH, so compose validation and live startup are blocked.

Executed checks:

- `node --check scripts/run-production-turbulence-certification.mjs`: passed
- `package.json` JSON parse: passed
- G5-B dry run against certification ports: completed and produced `artifacts/turbulence/g5b-dry-run-current.json`

Dry-run outcome:

- passed: worker fail-closed readiness with Redis unavailable, correlation lineage source audit
- blocked: live Redis, Postgres, API, worker, scheduler, restart, interruption, queue, webhook, and reconciliation drills
- failed: none

Blocked checks are not passes. Full G5-B success requires Docker or another real distributed runtime capable of launching the compose topology and executing the live turbulence drills.
