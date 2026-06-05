# Thread I1 - Deployment Foundation and Staging Runtime

Date: 2026-06-01

## Deployment Readiness Report

LifeNest now has a production-style local staging foundation for distributed runtime certification:

- API services: `api-a`, `api-b`
- Worker services: `worker-a`, `worker-b`
- Scheduler service: `scheduler`
- Infrastructure: Postgres 16, Redis 7 with AOF persistence, nginx ingress
- Migration service: one-shot `migrate` container with Prisma deploy and status gates
- Certification topology: matching certification compose file plus optional `turbulence-runner`

The runtime is not marked certified in this workstation because Docker is unavailable. The source and build gates pass; live turbulence remains blocked until Docker Desktop or an equivalent distributed staging environment is available.

## Runtime Topology Report

Staging compose topology:

1. `postgres` starts with persistent volume and healthcheck.
2. `redis` starts with AOF persistence, snapshot fallback, persistent volume, and healthcheck.
3. `migrate` waits for Postgres, validates runtime env, validates generated Prisma Client, runs `prisma migrate deploy`, then runs `prisma migrate status`.
4. `api-a` and `api-b` wait for Postgres, Redis, and successful migration, then run Prisma status gating before `dist/main.js`.
5. `worker-a`, `worker-b`, and `scheduler` wait for the same dependencies, then run Prisma status gating before the BullMQ worker entrypoint.
6. `nginx` waits for both API instances and exposes the staging ingress.

Both staging and certification compose networks are isolated internal bridge networks with explicit host ports for readiness and turbulence probes.

## Startup Dependency Graph

```mermaid
flowchart TD
  Postgres["postgres health"] --> Migrate["migrate: env + Prisma deploy/status"]
  Redis["redis health"] --> APIA["api-a Prisma status + API boot"]
  Redis --> APIB["api-b Prisma status + API boot"]
  Redis --> WorkerA["worker-a Prisma status + worker boot"]
  Redis --> WorkerB["worker-b Prisma status + worker boot"]
  Redis --> Scheduler["scheduler Prisma status + worker/scheduler boot"]
  Migrate --> APIA
  Migrate --> APIB
  Migrate --> WorkerA
  Migrate --> WorkerB
  Migrate --> Scheduler
  APIA --> Nginx["nginx ingress"]
  APIB --> Nginx
```

## Implemented Hardening

- Added strict runtime env validation for staging, certification, and production.
- Added fail-closed checks for `DATABASE_URL`, `REDIS_URL`, `BULLMQ_PREFIX`, `JWT_SECRET`, `ENCRYPTION_KEY`, Paystack secrets, and KoraPay secrets.
- Added production rejection for placeholder secrets and localhost dependency URLs.
- Added `.env.production.example` and expanded staging/certification env examples.
- Added Prisma runtime gate: generated client validation, deploy mode, and migration status mode.
- Updated API and worker Docker targets so their default command runs the Prisma status gate before application boot.
- Added API readiness migration check against `_prisma_migrations`.
- Added structured startup/readiness logs for API, worker, dependency hosts, runtime roles, and scheduler ownership paths.
- Added CI checks for runtime env examples, Prisma validate/generate, API build, optional multi-compose config validation, and optional Docker image build validation.
- Updated staging and certification compose files to use Prisma gates before service boot.
- Kept turbulence certification honest: blocked infrastructure remains blocked.

## Remaining Infra Blockers

- Docker CLI is not installed on this workstation, so compose config, Docker image build, container startup, and live certification topology cannot run here.
- No live Redis or Postgres endpoints are reachable on the staging/certification ports in this environment.
- `npm run certify:g5b` is runnable but blocked by missing Docker and absent live distributed services.
- No external deployment target or secret manager is configured in this thread; `.env.production.example` is only a contract.

## Local Staging Boot Commands

```bash
npm run staging:config
npm run staging:up
npm run certify:staging:runtime
npm run staging:down
```

Use these after Docker Desktop is installed and running. The staging command uses `.env.staging.example`; replace disposable secrets before using a shared staging environment.

## Turbulence Certification Commands

```bash
npm run certify:g5b:config
npm run certify:g5b
npm run certify:g5b:runner
npm run certify:g5b:down
```

`certify:g5b` performs a local build, starts the certification compose topology when Docker exists, mutates Redis/Postgres/process availability, and writes `artifacts/turbulence/g5b-live-current.json`.

## Validation Summary

Passed:

- `npm run check:runtime-env`
- `npm run check:infra`
- `npm run check:env`
- `npm --workspace apps/api run typecheck`
- `npm --workspace apps/api run build`
- `DATABASE_URL=postgresql://lifenest:lifenest@localhost:5432/lifenest?schema=public npm exec --workspace apps/api -- prisma validate --schema src/database/prisma/schema.prisma`
- `DATABASE_URL=postgresql://lifenest:lifenest@localhost:5432/lifenest?schema=public npm run prisma:generate`
- `npm run check:api:direct` with 141 passing tests

Blocked by missing Docker/runtime services:

- `npm run check:compose`
- `npm run check:docker-build`
- `npm run certify:staging:runtime`
- `npm run certify:g5b:config`
- `npm run certify:g5b`

The blocked certification runs wrote current evidence to:

- `artifacts/staging/g4a-runtime-current.json`
- `artifacts/turbulence/g5b-live-current.json`

## Production Confidence Assessment

The repository is materially closer to a real deployable staging runtime. The source, build, env, and Prisma gates are now in place, and the compose topology expresses the intended distributed runtime. I would not claim production or turbulence certification yet because this machine cannot execute the Docker topology. The next hard boundary is running the same commands on a Docker-enabled host and requiring all readiness, restart, queue, Redis, Postgres, and webhook turbulence checks to pass without blocked results.
