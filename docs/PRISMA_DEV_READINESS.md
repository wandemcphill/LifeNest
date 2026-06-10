# Prisma Dev Readiness

LifeNest keeps Prisma readiness checks non-destructive by default. The local
check can inspect package state, generated client state, migration artifacts,
seed wiring, and environment prerequisites without applying migrations or
writing to a database.

## Commands

From the repository root:

```sh
npm run prisma:generate
npm run check:prisma:dev
```

For the Stage 1 source-level gate, use the bundled sequence:

```sh
npm run check:stage1:source
```

That command runs Prisma Client generation before readiness and then checks
contracts, mobile contract parity, Phase 1 acceptance, production hardening, and
feature smoke coverage. It intentionally excludes external-service checks such
as Docker, Render, dependency probes, and Flutter CLI probes.

Use the strict gate when a worker needs missing generated client, migration, or
seed artifacts to fail acceptance:

```sh
npm run check:prisma:dev:strict
```

For the Stage 2 data/contract lane, run the source-only readiness check:

```sh
node scripts/check-data-contract-readiness.mjs
```

That check does not generate Prisma Client, run migrations, build apps, or hit
external services. It verifies high-risk API contract enum parity for payments
and verification, confirms Prisma enum coverage for normalized storage values,
and keeps the default Prisma seed no-write until reviewed local seed data is
approved.

## Local Prerequisites

- Install workspace dependencies with `npm install`.
- Create `.env` from `.env.example` or export `DATABASE_URL`.
- Use PostgreSQL for the Phase 1 schema.
- Keep NextGen, crisis, clinical, and prescription data review-gated; do not add
  default seed data for those flows without explicit review.

`DATABASE_URL` is required for `prisma validate` and migration-diff commands to
run against the intended PostgreSQL target. If it is missing, the readiness check
prints an explicit `SKIP` for validation instead of applying changes or guessing
at a database. Treat that skip as a local readiness gap before reviewing or
applying migration artifacts.

## Generated Prisma Client

The generated client must be built from
`apps/api/src/database/prisma/schema.prisma` and must include model types for the
schema. If the readiness check reports a stale or placeholder client, run:

```sh
npm run prisma:generate
```

This updates generated files under `node_modules`; it does not change the
database.

## Migration Artifact Readiness

Migration SQL should be generated for review before any database apply step. Use
Prisma's create-only mode:

```sh
npm run prisma:migrate:create-only
```

This requires a reachable development database because Prisma needs to compute
the diff, but `--create-only` writes the migration artifact without applying it.
Review the generated `migration.sql` before any apply/deploy command is used.

The readiness check expects reviewable artifacts under:

```text
apps/api/src/database/prisma/migrations/
```

## Seed Readiness

Default seeds should be explicit and safe for local development only. Before a
seed command is added, document the data classes it writes and keep sensitive
product flows out of the default path unless they have passed review.
