# Thread G4A Staging Infrastructure Report

Scope: disposable, real distributed staging infrastructure only. No healthcare feature expansion, UX redesign, AI workflow expansion, or marketplace changes.

## 1. Staging Topology Report

Primary topology is defined in `docker-compose.staging.yml`:

- `postgres`: PostgreSQL 16 with healthcheck and disposable named volume.
- `redis`: Redis 7 with AOF persistence and healthcheck.
- `migrate`: one-shot Prisma migration gate using `npx prisma migrate deploy`.
- `api-a`, `api-b`: two independent API runtimes with `LIFENEST_QUEUE_RUNTIME_ROLE=api`.
- `worker-a`, `worker-b`: two worker runtimes with `LIFENEST_QUEUE_RUNTIME_ROLE=worker`.
- `scheduler`: one scheduler-enabled worker with `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler`.
- `nginx`: staging reverse proxy balancing `api-a` and `api-b`.

This topology is intentionally disposable and cheap. It is suitable for local Docker hosts, short-lived cloud VMs, or translation into Render/Fly/Railway process groups.

## 2. Deployment / Runtime Report

Run commands:

```sh
npm run staging:config
npm run staging:up
npm run certify:staging:runtime
npm run staging:down
```

The runtime certifier is `scripts/certify-staging-runtime.mjs`. It validates Compose config, Redis, Postgres, migrations, API readiness, worker readiness, scheduler readiness, and DB-backed lease acquisition. It writes JSON evidence to `artifacts/staging/g4a-runtime-current.json`.

## 3. Readiness Validation Report

API readiness is expected at:

- `http://127.0.0.1:3101/api/ready`
- `http://127.0.0.1:3102/api/ready`

Worker readiness is expected at:

- `http://127.0.0.1:3201/readyz`
- `http://127.0.0.1:3202/readyz`
- `http://127.0.0.1:3203/readyz`

Readiness must fail closed when Redis, Postgres, or queue infrastructure is unavailable. Runtime roles are now included in readiness responses so certification can verify producer-only API pods and scheduler ownership boundaries.

## 4. Hydration Validation Report

The staging deployment includes a migration gate before API/worker startup. API readiness checks Postgres, Redis, and BullMQ producer health. Worker readiness waits for BullMQ workers/events and Nest domain processors before reporting ready.

Hydration is certified only when `certify:staging:runtime` passes against live infrastructure.

## 5. Runtime-Role Validation Report

Expected roles:

- API runtimes: `api`, `canProduce=true`, `canProcess=false`, `canSchedule=false`.
- Worker runtimes: `worker`, `canProcess=true`, `canSchedule=false`.
- Scheduler runtime: `worker,scheduler`, `canProcess=true`, `canSchedule=true`.

The certifier rejects any API runtime that can process or schedule queue jobs.

## 6. Infra Startup Report

Startup order:

1. Postgres and Redis become healthy.
2. `migrate` applies Prisma migrations.
3. API, workers, and scheduler start only after migration success.
4. Nginx starts after both API runtimes are healthy.

This avoids empty-but-ready startup states for app runtimes.

## 7. Staging Cost Estimate

Cheap disposable targets:

- Single Docker VM: 2 vCPU / 4 GB RAM, roughly $12-$30/month if left running, much less if ephemeral.
- Fly.io / Railway / Render equivalent: Postgres + Redis + 5 small app processes, roughly $25-$80/month depending on provider and uptime.
- Local Docker Desktop: no cloud cost, but not production-like enough for final certification if host networking or restart controls are unreliable.

Recommended default: one short-lived Docker-capable cloud VM for G4A/G4B drills, destroyed after certification artifacts are captured.

## 8. Operational Deployment Recommendations

- Prefer a disposable Docker-capable VM first; it maps directly to `docker-compose.staging.yml`.
- Use provider-managed Postgres/Redis for the next rehearsal once Compose certification passes.
- Keep scheduler as a separate runtime, not a flag on every worker.
- Do not proceed to healthcare ecosystem expansion until staging runtime certification and G3 turbulence certification both pass against live infrastructure.

## Current Workstation Result

This workstation cannot complete G4A live validation because Docker is not installed, WSL is not usable, and no local Postgres service is available. The bring-up assets are ready, but runtime certification must be run on a real Docker host or external staging provider.
