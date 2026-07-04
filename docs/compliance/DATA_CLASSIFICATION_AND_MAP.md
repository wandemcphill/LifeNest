# Data Classification & Map

Status: Draft v1 · Last updated: 2026-07

Classifies the data LifeNest holds, its sensitivity, retention, and where it
flows — the input to DPIAs, DSR tooling, and the residency decision.

## Sensitivity tiers

- **S3 — Sensitive (health):** highest protection under NDPA.
- **S2 — Personal (identifying):** name, email, phone, device, location bucket.
- **S1 — Operational:** org/service/inventory/booking metadata (may become S2/S3
  when linked to a person).
- **S0 — Public:** verified org public profile, published campaigns.

## Inventory

| Data | Tier | Owner/controller | Stored in / module | Notes |
|---|---|---|---|---|
| Account (name, email, phone) | S2 | LifeNest | `users`/`auth` | Minimal at signup |
| Blood type, donation history | S3 | LifeNest (donor) | `awareness` DonorProfile | Consent-gated |
| Eligibility deferrals (malaria, pregnancy, etc.) | S3 | LifeNest (donor) | `eligibility` | Reveals conditions — strict |
| Organ pledge / fertility interest | S3 | LifeNest (donor) | `awareness` registry | Pledge/intent only |
| Location | S2 | LifeNest | device + `awareness` | **Coarse bucket only** server-side |
| Patient records / consultation notes | S3 | **Institution** (LifeNest = processor) | `consultations`, `health-vault` | DPA governs |
| Prescriptions / lab orders | S3 | Institution | `consultations` | Consent + audit |
| Bookings | S2 | Institution | `appointments`/`consultations` | |
| Payments / payouts | S2 | LifeNest | `payments`, `wallet` | Hash-chained ledger |
| Life Credits | S1/S2 | LifeNest | `life-credits` | Non-cashable |
| Inventory | S1 | Institution | `inventory` | Movement ledger |
| Org verification docs (licenses) | S2 | Institution | `verification` | Restricted access |
| Audit logs | S2 | LifeNest | `audit` | Tamper-evident |
| Consent records | S2 | LifeNest | `privacy` consent ledger | Immutable history |

## Key data flows (and the guardrails)

1. **Emergency matching** (Phase 2): donor location → **coarse bucket** →
   matching engine → facility sees **anonymised counts** → PII revealed only
   after **mutual confirmation**. No exact location ever leaves the device.
2. **Cross-org referral** (hospital → lab → pharmacy): patient data shared only
   with **consent scoped to that referral**, audited, DPA-covered.
3. **Impact stats:** only a **verified-facility fulfilment event** increments
   impact. No self-reported health outcomes.
4. **AI assistant:** reads structured data via tools under the caller's
   permissions; does not persist new sensitive data without a declared purpose.

## Retention (defaults — **[confirm with counsel]**)

- Donation history / donor card: retained while account active; erasable on DSR.
- Clinical records: per institution policy + statutory medical-record retention.
- Audit/consent: retained for the statutory/limitation period even after erasure
  of the underlying record (retain the *fact* of consent/deletion, not the data).
- Payments: per financial-record retention rules.

## Residency

See [`DATA_RESIDENCY_AND_CROSS_BORDER.md`](DATA_RESIDENCY_AND_CROSS_BORDER.md).
Open item: confirm Render + Supabase regions.
