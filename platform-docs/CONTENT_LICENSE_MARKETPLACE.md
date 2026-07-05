# Content-License Marketplace — Scope

**Status:** Not built. This is a scoping document for a net-new feature — the only
existing footprint is the `content_license` commission category (default 40%,
recommended 18%), which resolves through `CommissionPolicyService` but has no flow
routing to it yet.

## 1. What it is

A B2B marketplace where a **creator** licenses a piece of their content (a NestReel
/ media asset) to an **institutional licensee** (hospital, NGO, university, employer)
for a defined use — e.g. a hospital licensing a health-education reel for its
waiting-room screens or intranet.

**Why take-rate, not subscription:** each deal is episodic, one-off, unpredictable
volume, and the platform is the trust/rights/payment layer between two parties.
Recommended platform cut **15–20%** (config sets `CONTENT_LICENSE_COMMISSION_PERCENT`,
category `content_license`). The licensee pays; the creator receives the rest.

## 2. Reuse map (reuse-over-rebuild)

| Concern | Reuse | Net-new |
|---|---|---|
| Content identity | NestReel / media asset (`nestreel.service.ts`, `creatorId`, `mediaUrl`, `contentType`) | A licensable flag + license terms per asset |
| Buyer identity | Organizations/Console (`organization.service.ts`, `InstitutionKind`) | "Licensee" role is just an org acting as buyer |
| Money hold (B2B) | Protected-transactions escrow (`entityType`), the same rails org bookings use | Add `content_license` to `ProtectedTransactionEntityType` |
| Settlement + split | `wallet.settlePayment` → `CommissionPolicyService` category `content_license` | Add wallet purpose `content_license` + `categoryForPurpose` mapping |
| External payment | Paystack/Korapay for orgs that pay by card | Webhook → escrow fund (already wired for bookings) |
| Governance | Audit trail via `AuditService` | License agreement as an auditable, retained record |

The money path is **identical in shape to the booking→escrow loop already shipped**
— that's the template. The genuinely new part is the **rights/terms model** and the
**agreement lifecycle**, not the payments.

## 3. Data model (new)

- **LicenseListing** — a creator offering an asset for license: `id`, `assetId`
  (NestReel), `creatorId`, `priceNgn`, `usageScope` (e.g. `internal_display`,
  `social_repost`, `educational`, `broadcast`), `territory`, `termDays`,
  `exclusivity` (`non_exclusive` | `exclusive`), `active`.
- **LicenseAgreement** (the order) — `id`, `listingId`, `licenseeOrgId`, `creatorId`,
  `amountNgn`, `status`, `protectedTransactionId`/`protectedReference` (escrow link),
  `grantedRights` (frozen copy of the terms at purchase), `startsAt`/`expiresAt`,
  `createdAt`. Idempotent per `(listing, licensee, reference)`.
- Prisma models + one migration, mirroring `OrgBooking`/`ServiceListing` durability
  (in-memory authoritative + best-effort Prisma, no boot hydration — matches siblings).

## 4. Lifecycle

```
draft(listing) → active(listing)
purchase → agreement: requested → paid(escrow funded) → active(rights granted)
                                     ↘ cancelled / refunded (escrow reversal)
active → expired (termDays elapses; a scheduler expires due agreements, like subscriptions)
```

Exclusivity guard: an `exclusive` purchase must reject if an overlapping active
exclusive agreement exists for the same asset+scope+territory+term window.

## 5. Money flow (reuses the booking→escrow template)

1. Licensee `POST .../license` → create `LicenseAgreement` + open escrow
   `checkout({ entityType: 'content_license', buyerId: orgOwner, recipientId: creator, amount })`.
2. Licensee funds (wallet or provider webhook) → escrow `funded_held`.
3. On escrow release → `wallet.settlePayment({ purpose: 'content_license', recipientId: creator })`
   → split at the `content_license` rate (creator gets 82%, platform 18%).
4. `listAgreements` reconciles status from escrow (advance-only), same as bookings.

No new money primitive — the split already exists in the commission policy.

## 6. API surface (new)

- `POST organizations/:orgId/license-listings` — creator publishes a listing (bookings-style capability gate).
- `GET .../license-listings` / `GET .../license-catalog` — discover licensable assets.
- `POST assets/:assetId/license` — licensee books + funds a license over escrow.
- `GET organizations/:orgId/licenses` — a licensee's active agreements (+ downloadable rights record).
- Contracts: routes + `LicenseListing`/`LicenseAgreement` DTOs.
- Mobile/console surfaces optional for v1 (API-first; console is the natural licensee UI).

## 7. Compliance & rights (the real hard part)

- **Consent to license**: the creator must explicitly grant licensing rights per asset
  — reuse the consent-ledger design (`docs/compliance/CONSENT_MANAGEMENT.md`).
- **Health-adjacent content**: a reel featuring a patient/third party needs the
  underlying subject's consent before it can be licensed onward — gate licensing
  behind a rights-cleared flag.
- **Rights record**: `grantedRights` on the agreement is a frozen, retained, auditable
  contract (scope/territory/term/exclusivity) — the artefact both parties rely on in a dispute.
- **Takedown/revocation**: if consent is withdrawn, active licenses need a revocation +
  pro-rata refund path (escrow reversal already supports refunds).
- Mark `[confirm with counsel]` for the licence-agreement wording and IP assignment.

## 8. Phased build

- **A — rails**: escrow `content_license` entityType + wallet purpose/category mapping
  + set `CONTENT_LICENSE_COMMISSION_PERCENT=18`. (Small; unlocks the split end-to-end.)
- **B — listings**: LicenseListing model/migration + create/list/catalog endpoints +
  the per-asset "licensable + rights-cleared" flag.
- **C — agreements**: LicenseAgreement model + purchase→escrow→settle loop +
  reconciliation + exclusivity guard + expiry scheduler.
- **D — rights & consent**: consent-ledger integration, frozen rights record,
  revocation/refund path, retention.
- **E — surfaces**: console licensee UI (buy + manage licenses), creator listing UI.

## 9. Open decisions (need product/legal input)

- Who is the escrow **buyer** for an org — the org's `ownerUserId`, or an org sub-account/wallet?
- Exclusivity model: per-asset, or per-(scope, territory)? Determines the overlap guard.
- Pricing: flat per-license, or tiered by usage scope / audience size?
- Is v1 institution-only (Console), or also creator↔creator licensing?
- External-payer (card) required for v1, or wallet-funded institutions only?

## Bottom line

The **payments are a solved problem** — this reuses the booking→escrow loop and the
existing `content_license` commission category verbatim. The real work is the
**rights/terms model + consent gating + agreement lifecycle**. Estimate: Phase A is
an afternoon; B–C are the bulk; D is where legal/compliance sign-off gates a launch.
