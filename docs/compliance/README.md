# LifeNest Compliance & Data Governance

Status: Draft v1 · Owner: DPO / Eng · Last updated: 2026-07

> These documents are **engineering and process direction**, not legal advice.
> Every item marked **[confirm with counsel]** must be reviewed by a qualified
> Nigerian data-protection lawyer / the appointed DPO before launch.

LifeNest processes **sensitive personal data** (health) at scale — blood type,
donation history, eligibility deferrals (which reveal conditions), organ pledges,
fertility interest, cross-organisation patient records, and location. This
places LifeNest in the highest-risk category under the **Nigeria Data Protection
Act (NDPA) 2023**, enforced by the **Nigeria Data Protection Commission (NDPC)**.

Compliance here is not overhead: an executed **Data Processing Agreement** and a
credible NDPA posture are a **procurement gate** for hospital, NGO, and
government (Enterprise-tier) contracts.

## Documents

| Doc | Purpose |
|---|---|
| [`NDPA_COMPLIANCE.md`](NDPA_COMPLIANCE.md) | Obligations mapped to LifeNest modules and controls |
| [`DATA_CLASSIFICATION_AND_MAP.md`](DATA_CLASSIFICATION_AND_MAP.md) | What data we hold, its sensitivity, and where it flows/lives |
| [`CONSENT_MANAGEMENT.md`](CONSENT_MANAGEMENT.md) | The consent ledger: granular, purpose-specific, revocable |
| [`DATA_SUBJECT_RIGHTS.md`](DATA_SUBJECT_RIGHTS.md) | Access, rectification, erasure, portability flows |
| [`DPIA_TEMPLATE.md`](DPIA_TEMPLATE.md) | Data Protection Impact Assessment template (per feature/pillar) |
| [`DATA_PROCESSING_AGREEMENT_TEMPLATE.md`](DATA_PROCESSING_AGREEMENT_TEMPLATE.md) | DPA baked into institution onboarding |
| [`DATA_RESIDENCY_AND_CROSS_BORDER.md`](DATA_RESIDENCY_AND_CROSS_BORDER.md) | Hosting regions + cross-border transfer decision |
| [`BREACH_NOTIFICATION_RUNBOOK.md`](BREACH_NOTIFICATION_RUNBOOK.md) | Detect → contain → notify workflow |

Related: [`../../architecture/OFFLINE_TOLERANCE.md`](../../architecture/OFFLINE_TOLERANCE.md),
[`../../platform-docs/LIFE_NETWORK_AND_INSTITUTION_OS.md`](../../platform-docs/LIFE_NETWORK_AND_INSTITUTION_OS.md).

## Roles

- **Controller** — LifeNest, for consumer accounts and donor data.
- **Processor** — LifeNest, when acting on behalf of an institution (the
  controller) for that institution's patient/booking data. Governed by the DPA.
- **DPO** — must be appointed; owns this set, DPIAs, breach response, and the
  NDPC relationship. **[confirm with counsel]** whether LifeNest qualifies as a
  "data controller/processor of major importance" requiring NDPC registration.

## Compliance track (runs parallel to product phases)

1. Appoint DPO; decide data residency (open item).
2. Ship consent ledger + audit-everywhere + DPA-in-onboarding (Phase 1).
3. DPIA for the blood pillar before Emergency Radius (Phase 2).
4. DPIA + counsel sign-off per organ/fertility pillar before it ships (Phase 4+).
5. Breach runbook rehearsed; NDPC registration completed if required.
