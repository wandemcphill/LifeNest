# Data Subject Rights (DSR)

Status: Draft v1 · Last updated: 2026-07

NDPA grants individuals rights of **access, rectification, erasure,
restriction, objection, and portability**. LifeNest already implements the
hardest parts for clinical data in `consultations` (export/deletion request +
access-lineage) — this generalises that spine platform-wide.

## Rights & flows

| Right | Flow | Notes |
|---|---|---|
| **Access** | User requests → assemble all records by `subjectId` across modules → deliver machine-readable export | Include consent history + audit-of-access |
| **Rectification** | Edit profile fields; corrections logged | Some clinical fields editable only by the institution controller |
| **Erasure** | Request → verify → erase/anonymise across modules → retain the *fact* of deletion | See retention carve-outs below |
| **Portability** | Structured export (JSON) of user-provided + observed data | Reuse the access export |
| **Restriction / objection** | Toggle purposes in the consent ledger; stop specific processing | Immediate effect |

## Erasure carve-outs (**[confirm with counsel]**)

Do **not** erase where law requires retention:
- Financial/payment records (statutory retention).
- Clinical records held by an **institution controller** (their retention duty;
  LifeNest as processor acts on their instruction).
- Audit + consent *facts* (retain that data existed and was deleted).
- Hash-chained ledgers: never rewrite history — **tombstone/redact** referenced
  PII in metadata, keep the integrity chain intact.

## Orchestration

- A `dsr` service coordinates fan-out across modules (users, awareness, consultations,
  health-vault, payments, life-credits, inventory, consent).
- SLA target: acknowledge promptly; fulfil within the statutory window
  **[confirm exact days with counsel]**.
- Every DSR action is audited.

## Institution vs consumer

- Consumer DSRs: LifeNest (controller) fulfils directly.
- Institution-controlled patient data: LifeNest (processor) **routes the request
  to the institution** and assists per the DPA.
