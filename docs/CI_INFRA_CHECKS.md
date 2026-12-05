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

The local baseline workflow has three jobs.

### `static-canon` (mandatory API verification)

1. `node scripts/check-canon.mjs`
2. `node scripts/verify-baseline.mjs`
3. `node scripts/check-infra-config.mjs`
4. `node scripts/check-env-inventory.mjs`
5. `node scripts/check-runtime-env-examples.mjs`
6. `node scripts/run-docker-compose-check-if-available.mjs` (optional skip only when Docker is absent; labelled as optional)
7. Mandatory `npm ci` (fails if `package-lock.json` is missing)
8. `node scripts/check-dependency-health.mjs` after install
9. Prisma validate/generate
10. Mandatory `npm --workspace packages/contracts run check`
11. Mandatory `npm --workspace apps/api run typecheck`
12. Mandatory `npm --workspace apps/api run build`
13. `node scripts/run-docker-build-check-if-available.mjs` (optional when Docker is absent)
14. Mandatory API direct tests: Health Vault, home-visit, Care Circle, consultation DB authority, consultation access, runtime env placeholders, commerce/pharmacy honesty, payment webhook inbox, wave20 payments honesty

### `mobile-verify` (mandatory Flutter verification)

1. Install Flutter stable via `subosito/flutter-action@v2` and print `flutter --version`
2. `flutter pub get`
3. Mandatory `flutter analyze` (missing Flutter fails the job)
4. Mandatory `flutter test` full suite
5. `node scripts/build-mobile-web-release.mjs --check-env`
6. Mandatory `node scripts/build-mobile-web-release.mjs` JS web release build with non-secret staging-shaped dart-defines

A skipped Flutter CLI is not a passed mobile check. Wasm remains separately uncertified while `socket_io_client` still lacks a Wasm-safe path (web transport now uses `package:web` fetch). A successful JS web release build is not a wasm pass.

### `postgres-integration` (mandatory disposable PostgreSQL)

Applies migrations and runs `storefront-postgres.integration.spec.ts`.

The workflow is intentionally non-deploying. It must not run `kubectl`, `terraform apply`, `docker push`, or cloud-provider deployment commands.
