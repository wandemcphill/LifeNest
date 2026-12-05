# LifeNest CI Infra Checks

Date: 2026-05-27
Status: Source-only CI evidence for Phase E infra validation

## Source-only gates

These gates do not require Docker, kubectl, cloud credentials, or deployment access:

- `npm run check:infra` validates Dockerfile stages, Compose service wiring, Kubernetes deployment source, probe paths, non-root worker posture, and CI wiring.
- `npm run check:env` compares `.env.example`, Compose interpolation, Compose service environment keys, Kubernetes deployment env keys, and infra script `process.env` usage.
- `npm run check:runtime-env` verifies staging, certification, and production env examples carry the critical runtime secrets and fail-closed validation toggles.
- `npm run check:hardening` keeps the broader production hardening register aligned with route, queue, media, deployment, and contract evidence.

## Docker optional gate

`npm run check:compose` runs `docker compose config --quiet` for local, staging, and certification topology files only when Docker Compose is available. It exits successfully with an explicit skip message on machines without Docker, so CI can still collect source-only evidence. Use `npm run check:compose:strict` on a Docker-enabled runner when Compose availability is required.

`npm run check:docker-build` builds the API and worker Docker targets when Docker is available. Use `npm run check:docker-build:strict` on Docker-enabled runners where image build evidence is mandatory.

## Env inventory

Shared runtime variables expected across `.env.example`, Compose, and Kubernetes include:

| Variable | Source expectation |
| --- | --- |
| `DATABASE_URL` | `.env.example`, Compose API/worker, Kubernetes API/worker secret refs |
| `NODE_ENV` | `.env.example`, Compose API/worker |
| `REDIS_URL` | `.env.example`, Compose API/worker, Kubernetes API/worker secret refs |
| `OPENSEARCH_NODE` | `.env.example`, Compose API/worker, Kubernetes API/worker config refs |
| `BULLMQ_PREFIX` | `.env.example`, Compose API/worker, Kubernetes API/worker |
| `LIFENEST_QUEUE_RUNTIME_ROLE` | `.env.example`, Compose API/worker/scheduler |
| `WORKER_HEALTH_PORT` | `.env.example`, Compose worker, Kubernetes worker |
| `PORT` | `.env.example`, Compose API |
| `CORS_ORIGINS` | `.env.example`, Compose API |

Local-only variables such as `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`, `REDIS_PORT`, `OPENSEARCH_PORT`, `OPENSEARCH_PERF_PORT`, `API_PORT`, `NGINX_PORT`, `FLUTTER_BIN`, and `LIFENEST_*` preview/check toggles are intentionally allowed outside Kubernetes.

Secret placeholders stay in `.env.example` as names only. They must be supplied by real secret stores outside source control: `JWT_SECRET`, `ENCRYPTION_KEY`, payment webhook secrets, LiveKit certificate, and object-storage access keys.

Staging and certification examples intentionally include disposable local placeholder values so the required secret names stay visible. `validateRuntimeEnvironment()` rejects placeholder secrets whenever `LIFENEST_RUNTIME_ENV_VALIDATION=strict`, and whenever `NODE_ENV` is `staging`, `certification`, or `production`. Loading `.env.staging.example` or `.env.certification.example` unchanged will fail closed at startup because the payment values contain the `placeholder` fragment. Replace those values before expecting a local Compose boot. Compose config validation does not itself prove the process can boot.

## CI execution

The local baseline workflow runs:

1. `node scripts/check-canon.mjs`
2. `node scripts/verify-baseline.mjs`
3. `node scripts/check-infra-config.mjs`
4. `node scripts/check-env-inventory.mjs`
5. `node scripts/check-runtime-env-examples.mjs`
6. `node scripts/check-dependency-health.mjs`
7. `node scripts/run-docker-compose-check-if-available.mjs`
8. Prisma validate/generate and API build validation after dependency install
9. `node scripts/run-docker-build-check-if-available.mjs`
10. Optional dependency-backed checks for contracts, API, Flutter analysis, and mobile UI
11. API direct tests include `consultation-db-authority.spec.ts` and `runtime-env-placeholders.spec.ts`
12. `node scripts/build-mobile-web-release.mjs --check-env` and `node scripts/run-mobile-web-release-dry-run-if-available.mjs`. A skipped Flutter CLI or a JS dry-run probe is not a wasm or socket pass. Wasm stays blocked by `dart:html` in `apps/mobile/lib/core/network/api_transport_web.dart` and by `socket_io_client`.

The workflow is intentionally non-deploying. It must not run `kubectl`, `terraform apply`, `docker push`, or cloud-provider deployment commands.
