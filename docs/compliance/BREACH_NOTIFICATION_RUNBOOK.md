# Data Breach Notification Runbook

Status: Draft v1 · Last updated: 2026-07 · **[confirm timelines/thresholds with counsel]**

A personal-data breach is any unauthorised access, loss, alteration, or
disclosure of personal data. Given LifeNest holds **sensitive health data**,
most breaches will be high-risk.

## Roles

- **Incident Lead** (on-call eng) — contains and coordinates.
- **DPO** — owns the regulatory decision + NDPC/subject notification.
- **Comms/Legal** — external messaging.

## Timeline (targets)

| Step | Target |
|---|---|
| Detect & triage | immediately |
| Contain | ASAP (revoke keys/sessions, isolate) |
| Assess risk & scope | within hours |
| **Notify NDPC** (if risk to subjects) | **within 72h of awareness** |
| Notify affected subjects | without undue delay where high risk |
| Notify affected institution Controllers | without undue delay (per DPA) |
| Post-incident review | within 1–2 weeks |

## Workflow

1. **Detect** — via `security` signals, `observability` alerts, audit anomalies,
   or report. Open an incident.
2. **Contain** — rotate credentials/keys, revoke sessions/tokens, disable the
   affected path, snapshot evidence.
3. **Assess** — what data (tier), how many subjects, likelihood of harm. Use
   [`DATA_CLASSIFICATION_AND_MAP.md`](DATA_CLASSIFICATION_AND_MAP.md).
4. **Notify** — NDPC + subjects + Controllers per the matrix above. Record in
   the breach register.
5. **Remediate & review** — fix root cause; update DPIA/controls; rehearse.

## Breach register (maintain)

`date | detectedBy | dataCategories | subjectsAffected | riskRating | NDPC-notified(Y/N, when) | subjects-notified | rootCause | remediation | status`

## Preventive controls (already available)

- Idempotency + hash-chained ledgers limit tamper/replay damage.
- RBAC + audit on sensitive access → faster scoping.
- `security` rate-limiting + suspicious-signal detection → earlier detection.
- Coarse-geo + no-PII-until-confirm → smaller blast radius for donor data.

## Rehearsal

Run a tabletop breach exercise before Phase 2 launch and at least annually.
