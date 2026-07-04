# Data Protection Impact Assessment (DPIA) — Template

Status: Template v1 · Last updated: 2026-07

A DPIA is **required** before shipping any high-risk processing. Every donation
pillar (blood, organ, fertility, tissue) qualifies. Copy this template per
feature/pillar; the DPO signs off before launch. **[review with counsel]**

---

## DPIA: <feature/pillar name>

**Version / date / author / DPO reviewer:**

### 1. Description of processing
- What data (reference [`DATA_CLASSIFICATION_AND_MAP.md`](DATA_CLASSIFICATION_AND_MAP.md)):
- Purposes:
- Data subjects (donors, patients, staff, minors?):
- Volume / scale:
- Controller/processor role:
- Modules touched:

### 2. Necessity & proportionality
- Lawful basis / consent purpose(s):
- Why this data is necessary (minimisation):
- Retention:
- Data subject rights supported:

### 3. Data flows
- Diagram / description (collection → processing → sharing → storage):
- Cross-border transfer? (see residency doc):
- Third parties / sub-processors:

### 4. Risks to individuals
| Risk | Likelihood | Severity | Affected |
|---|---|---|---|
| Re-identification from "anonymised" data | | | |
| Exposure of health condition (via deferral) | | | |
| Location exposure | | | |
| Coercion / undue inducement (VNRBD) | | | |
| Unauthorised cross-org access | | | |

### 5. Mitigations (map to controls)
- Coarse geo / no-PII-until-confirm:
- Consent ledger + granular purposes:
- RBAC + audit of sensitive access:
- Verified-facility gating + tiered verification:
- Life Credits non-cashable / behavior-only:
- Encryption / residency:

### 6. Residual risk & decision
- Residual risk rating:
- DPO decision (proceed / proceed-with-conditions / do-not-proceed):
- Conditions / follow-ups:
- **Consultation with NDPC required?** (for high residual risk) **[confirm]**

### 7. Sign-off
- DPO:  Eng lead:  Legal:  Date:

---

## First DPIA to complete

**Blood pillar (before Phase 2 / Emergency Radius).** Highest-risk items:
location, deferral-condition exposure, VNRBD/inducement, facility trust.
