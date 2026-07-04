# Data Residency & Cross-Border Transfer

Status: **Decided — data resident in Nigeria (Lagos)** · Last updated: 2026-07

## Decision (2026-07)

LifeNest personal/health data is to be **resident in Nigeria (Lagos)**. No
cross-border transfer of Nigerian personal data is intended. This removes the
NDPA cross-border concern **provided the hosting actually sits in-country.**

> **Engineering follow-up (must verify, does not block Phase 1 build):** Render
> and Supabase do not obviously offer a Lagos/Nigeria region — their defaults are
> US/EU (Supabase's nearest is typically South Africa). To honour this decision,
> confirm each component's real region and, where a Nigeria region isn't
> available, plan migration to a Nigeria-capable host / local data centre before
> sensitive donor/patient data is persisted at scale (Phase 1 step 3+). Until
> verified in-country, treat the deployment as still transferring data offshore.


Under NDPA, transferring Nigerian personal data **outside Nigeria** requires an
adequate legal basis (adequacy decision, appropriate safeguards, or the data
subject's explicit consent). Because LifeNest holds **sensitive health data**,
this is a material architecture decision, not a formality.

## The open question (action required)

Confirm the hosting regions of the current stack:

| Component | Provider | Region | Status |
|---|---|---|---|
| API | Render (`lifenest-api.onrender.com`) | **UNKNOWN — confirm** | ⛔ blocker |
| Database | Supabase (Postgres pooler) | **UNKNOWN — confirm** | ⛔ blocker |
| Object storage | (per `OBJECT_STORAGE_*` env) | **UNKNOWN — confirm** | ⛔ blocker |
| Comms (SMS/push) | `sms` provider / FCM | **UNKNOWN — confirm** | confirm |
| Cache | Redis | **UNKNOWN — confirm** | confirm |

> Until these are confirmed, assume data may be leaving Nigeria and treat the
> deployment as making a cross-border transfer.

## Decision matrix

- **If all in a Nigerian / approved African region:** lowest friction; document
  it as a selling point ("data stays in Nigeria").
- **If US/EU (typical Render/Supabase defaults):** we are transferring Nigerian
  health data offshore. Options:
  1. **Relocate** to a Nigeria/African region (Render + Supabase region choice,
     or an alternative provider). *Preferred for enterprise/government sales.*
  2. **Keep offshore + add safeguards:** explicit consent for transfer + DPA
     safeguards + provider commitments. Higher legal load; may still fail gov
     procurement. **[confirm adequacy of this route with counsel]**

## Recommendation

Target **data-in-Nigeria** before scaling institutional/government contracts.
Retrofitting residency after a large data footprint is expensive and can block
Enterprise deals. Decide before Phase 2 (Emergency Radius adds location data).

## Follow-ups

- [ ] Confirm regions for every component above.
- [ ] Choose relocate vs safeguards; record the decision here.
- [ ] Reflect sub-processors + regions in the DPA Annex A.
- [ ] Add "cross-border transfer" consent purpose if any offshore processing
      remains (see [`CONSENT_MANAGEMENT.md`](CONSENT_MANAGEMENT.md)).
