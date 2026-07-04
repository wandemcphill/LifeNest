# Consent Management (Consent Ledger)

Status: Draft v1 · Last updated: 2026-07

Under NDPA, sensitive (health) processing needs **explicit, granular, purpose-
specific, revocable** consent — never a blanket Terms acceptance. This is a
first-class system, not a checkbox.

## Design

Elevate the `privacy` module into a **consent ledger** (append-only history,
same philosophy as the wallet ledger + `audit`).

**Model (`ConsentRecord`):**
- `id`, `subjectId` (user), `purpose` (enum), `scope` (e.g. facility class,
  data categories), `status` (`granted` | `revoked`), `policyVersion`,
  `grantedAt` / `revokedAt`, `source` (screen/flow), `evidence` (hash of the
  shown text), `actorId`.
- History is immutable: a revocation is a **new record**, never an edit.

**Purposes (initial):**
- `donor_profile` — hold blood type & donation history.
- `emergency_matching` — share coarse eligibility with verified facilities.
- `clinical_records` — store/share consultation data (per institution/referral).
- `marketing_content` — receive campaigns/education.
- `analytics_improvement` — aggregate, non-identifiable analytics.
- `ai_assistant` — process queries with health context.

Each is **independently toggleable**; withdrawing one must not break others.

## Rules

- No S3 processing proceeds without a matching `granted` `ConsentRecord`.
- Revocation takes effect immediately; downstream jobs check consent at use-time.
- On policy change, re-consent is required for materially new purposes (bump
  `policyVersion`).
- Minors: **[confirm with counsel]** — NextGen/teen flows require guardian
  consent; the app already has guardian-linkage primitives in consultations.

## Surfaces

- **Consumer app:** a "Privacy & consent" screen listing every purpose with
  plain-language descriptions and per-purpose toggles + history.
- **Institution DPA:** a separate controller↔processor agreement (see the DPA
  template), distinct from individual consent.

## Audit

Every grant/revocation writes to `audit`. DSR exports include the full consent
history. The *fact* of consent/withdrawal is retained even after data erasure.
