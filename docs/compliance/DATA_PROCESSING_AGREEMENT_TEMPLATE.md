# Data Processing Agreement (DPA) — Template

Status: Template v1 · Last updated: 2026-07

> **[Legal draft — must be finalised and approved by counsel before use.]**
> Presented to and accepted by every institution at onboarding (versioned,
> audited). Required before Enterprise/clinical capabilities are granted.

Where LifeNest processes patient/booking data on behalf of an institution, the
**institution is the Controller** and **LifeNest is the Processor**. This DPA
governs that relationship (distinct from individual user consent).

---

## Parties
- **Controller:** <Institution legal name, RC number, address>
- **Processor:** LifeNest <legal entity>

## 1. Subject matter & duration
Processing of personal data for the LifeNest services subscribed to, for the
term of the subscription and any wind-down period.

## 2. Nature & purpose of processing
Bookings, payments, clinical records, prescriptions, lab orders, inventory,
campaigns, and (Enterprise) emergency coordination, as configured by the
Controller.

## 3. Categories of data & data subjects
- Data subjects: the Controller's patients, donors, and staff.
- Categories: identity, contact, health/clinical (sensitive), booking, payment.

## 4. Controller obligations
Ensure a lawful basis/consent for data it uploads; issue lawful instructions;
handle its own patients' DSRs (with Processor assistance).

## 5. Processor obligations
- Process only on documented Controller instructions.
- Confidentiality of personnel; **RBAC + audit**.
- **Security measures** (encryption in transit/at rest, access control,
  monitoring) — see [`NDPA_COMPLIANCE.md`](NDPA_COMPLIANCE.md) §4.
- **Sub-processors:** listed; Controller notified of changes; equivalent terms
  flowed down (e.g., hosting/DB provider — see residency doc).
- **Assist** the Controller with DSRs, DPIAs, and breach obligations.
- **Breach notification** to the Controller **without undue delay** on becoming
  aware — see [`BREACH_NOTIFICATION_RUNBOOK.md`](BREACH_NOTIFICATION_RUNBOOK.md).
- **Return/deletion** of data at end of term (subject to statutory retention).

## 6. International transfers
No transfer of Controller data outside Nigeria except under an adequate legal
basis with safeguards — see
[`DATA_RESIDENCY_AND_CROSS_BORDER.md`](DATA_RESIDENCY_AND_CROSS_BORDER.md).

## 7. Audit
Controller may audit compliance (reports / reasonable inspection), subject to
confidentiality and other Controllers' data protection.

## 8. Liability, indemnity, governing law
Per the master subscription agreement; governed by the laws of the Federal
Republic of Nigeria. **[counsel to complete]**

## Annexes
- **A.** Sub-processor list (hosting, DB, comms/SMS, payments).
- **B.** Technical & organisational security measures.
- **C.** Categories of data & processing per module.
