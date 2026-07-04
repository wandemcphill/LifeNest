# NDPA 2023 Compliance — Obligations mapped to LifeNest

Status: Draft v1 · Last updated: 2026-07 · **[confirm all with counsel]**

Governing law: **Nigeria Data Protection Act (NDPA) 2023**; regulator: **Nigeria
Data Protection Commission (NDPC)**. The **NDPR 2019** is the earlier regulation
and remains referenced, but the Act is the statute. **Health data is sensitive
personal data** and attracts the strictest obligations.

## 1. Lawful basis & consent

- Sensitive (health) data requires an **explicit, specific, informed, freely
  given, revocable** consent — **not** a blanket Terms acceptance.
- Consent must be **granular per purpose** (e.g., "share my blood type with
  verified facilities for emergency matching" is separate from "use my data for
  service improvement").
- **Control:** the consent ledger — see [`CONSENT_MANAGEMENT.md`](CONSENT_MANAGEMENT.md).
  Elevate the `privacy` module; record every grant/revocation with timestamp,
  purpose, and version, backed by `audit`.

## 2. Data minimisation & purpose limitation

- Collect only what a purpose needs. **Coarse geo only** (radius bucket, never a
  pin). **No PII exchanged until both parties confirm** in the emergency flow.
- **Control:** enforced in code (matching engine uses buckets; PII fields gated
  behind mutual-confirm state). Reviewed in each DPIA.

## 3. Data subject rights

Access, rectification, **erasure**, restriction, objection, portability.
- **Control:** consultations already implements clinical **export/deletion
  request** flows + access-lineage — generalise this platform-wide. See
  [`DATA_SUBJECT_RIGHTS.md`](DATA_SUBJECT_RIGHTS.md).

## 4. Security of processing

- Encryption in transit (TLS) and at rest; **RBAC** (auth roles + org seat
  roles); least privilege; **audit logging of every sensitive read/write**.
- **Control:** `roles`/RBAC + `audit` + `security` + `observability` modules.
  Extend audit coverage to all sensitive reads (not only writes).

## 5. Accountability & governance

- **DPO** appointed; **records of processing**; **DPIA** for high-risk
  processing (all donation pillars qualify) — see [`DPIA_TEMPLATE.md`](DPIA_TEMPLATE.md).
- **[confirm with counsel]** whether LifeNest must register with the NDPC as a
  controller/processor of major importance (threshold based on volume/sensitivity).

## 6. Controller / processor & DPAs

- LifeNest is **controller** for consumer/donor data and **processor** for an
  institution's patient/booking data.
- **Every institution must accept a DPA at onboarding** (versioned, audited).
  See [`DATA_PROCESSING_AGREEMENT_TEMPLATE.md`](DATA_PROCESSING_AGREEMENT_TEMPLATE.md).
  This is a **revenue gate** for Enterprise buyers.

## 7. Cross-border transfer

- Transferring Nigerian personal data outside Nigeria requires an adequate
  legal basis (adequacy, safeguards, or explicit consent).
- **Open item:** confirm **Render** and **Supabase** hosting regions. If US/EU,
  we are transferring Nigerian health data offshore and must add safeguards +
  consent, or relocate to a Nigerian/African region. See
  [`DATA_RESIDENCY_AND_CROSS_BORDER.md`](DATA_RESIDENCY_AND_CROSS_BORDER.md).

## 8. Breach notification

- Notify the **NDPC within 72 hours** of becoming aware of a breach likely to
  risk data subjects; notify affected subjects where high risk. **[confirm exact
  timeline/threshold with counsel]**
- **Control:** [`BREACH_NOTIFICATION_RUNBOOK.md`](BREACH_NOTIFICATION_RUNBOOK.md).

## 9. Special categories & sector rules

- Organ/tissue and fertility are additionally governed by the **National Health
  Act 2014** and sector regulators; commercial dealing in tissue/organs is
  prohibited. These pillars ship **education + registry-of-intent only**, per-
  pillar DPIA + counsel sign-off first. **[confirm with counsel]**

## Compliance-by-design checklist (per feature PR)

- [ ] Purpose(s) declared; consent scope added to the consent ledger.
- [ ] Only minimal fields collected; geo coarse; PII gated behind mutual confirm.
- [ ] Sensitive reads/writes audited.
- [ ] DSR (export/delete) covers new data.
- [ ] DPIA updated if processing is new/high-risk.
- [ ] No new cross-border transfer without safeguards.
