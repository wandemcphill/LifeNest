# THREAD G5-C Live Certification Report

Generated: 2026-06-05T21:58:27.078Z
Run id: `g5c-20260605215827-eppz2`
Machine-readable report: `docs/THREAD_G5C_LIVE_CERTIFICATION_REPORT.json`

## Certification Decision

**NOT CERTIFIED.**

This execution did not complete with zero blocked and zero failed checks. It must not be used as launch evidence.

## Environment Probe

| Check | Status | Notes |
| --- | --- | --- |
| Docker CLI available | BLOCKED | Docker CLI is not available on PATH |

## Pass/Fail Matrix

| Drill | Status | Evidence | Notes |
| --- | --- | --- | --- |
| Redis Restart Turbulence | BLOCKED | redis-connectivity, bullmq-multi-worker, redis-restart, redis-interruption | Docker CLI is not available on PATH |
| Worker Crash Turbulence | BLOCKED | worker-crash-recovery, worker-a-restart-readiness | Docker CLI is not available on PATH |
| API Crash Turbulence | BLOCKED | api-readiness, api-a-restart-readiness | Docker CLI is not available on PATH |
| Scheduler Contention | BLOCKED | postgres-lease-contention, scheduler-restart-readiness | Docker CLI is not available on PATH |
| Webhook Storm | BLOCKED | postgres-webhook-storm, api-webhook-storm | Docker CLI is not available on PATH |
| Trust/Discovery Turbulence | BLOCKED | g5c-trust-discovery-live | Docker CLI is not available on PATH |
| Clinical Continuity Recovery | BLOCKED | g5c-clinical-continuity-live | Docker CLI is not available on PATH |
| Reconciliation Verification | BLOCKED | postgres-reconciliation-readback | Docker CLI is not available on PATH |
| Queue Replay | BLOCKED | bullmq-multi-worker, redis-restart, redis-interruption | Docker CLI is not available on PATH |
| DLQ Recovery | BLOCKED | dlq-poison-job | Docker CLI is not available on PATH |
| Outbox Contention | BLOCKED | postgres-outbox-claim-race | Docker CLI is not available on PATH |

## Domain Drill Evidence

| Check | Status | Notes |
| --- | --- | --- |

## Runner Summary

- Runner did not execute because a preflight or topology blocker occurred first.

## NOTES

- Docker CLI available: Docker CLI is not available on PATH. Install Docker Desktop or put docker.exe and the Compose plugin on PATH, then rerun this script.

## Production Verdict

NO GO for G5-C launch evidence until this suite runs against the local certification Docker stack with every drill passing.

Final certified value: `false`
