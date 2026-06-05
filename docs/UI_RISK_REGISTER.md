# LifeNest UI Risk Register

Date: 2026-05-27
Owner: UI Docs worker
Status: ACTIVE EXPANDED REGISTER - PHASE 1 FOUNDATIONS RECORDED
Last source checks: `node scripts\check-canon.mjs`, `node scripts\check-production-hardening.mjs`, and `node scripts\check-feature-smoke.mjs` passed 2026-05-27.
Unresolved blockers: review owners are not yet assigned outside the repo.

## Phase 1 Risk Posture

Phase 1 reduces implementation risk by landing durable auth/session primitives, `/api` route alignment, global auth/roles/consent guards, generic consent and PHI storage services, queue topology/local replay guards, and wallet/payment Prisma persistence mirrors. None of those foundations equals product, legal, clinical, safeguarding, regulatory, or payments approval. Items remain open until the Approval Rule below is satisfied.

## Risk Register

| ID | Area | Type | User impact | Current UI stance | Required reviewer | Ship status | Owner | Next action | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| RISK-001 | FYP ranking | safety/fairness | Ranking may over-amplify unsafe, stale, or low-quality health content. | Require explanation tags and moderation suppression states. | product/safety/data | blocks final ranking | UI-3 | Confirm ranking signals and suppression rules. | open |
| RISK-002 | Video metadata | privacy/safety | Thumbnails, captions, or transcripts may expose sensitive details. | Show metadata state without exposing unavailable assets. | privacy/safety/product | placeholder allowed | UI-4/UI-5 | Define metadata visibility and retention. | open |
| RISK-003 | Upload limits | trust/security | Users may upload unsupported or excessive files. | Avoid hardcoded limits; show policy-pending labels. | security/product/legal | placeholder allowed | UI-5/UI-7/UI-8 | Confirm file types, caps, and review SLA. | open |
| RISK-004 | Parent/guardian policy | safeguarding/privacy | Guarded flows could collect or reveal youth-sensitive data incorrectly. | Generic consent storage exists; collect no sensitive youth data until policy is approved. | safeguarding/privacy/legal | blocks release | UI-3/UI-8 | Map approved policy to consent scopes, guardian relationship, visibility, revocation, and retention. | open - review gated |
| RISK-005 | Deep links | security/privacy | Unauthorized links could expose private rooms, consultations, DMs, or wallet data. | `/api` base and global auth default exist; route to safe fallback on unknown, expired, or unauthorized targets. | security/product | blocks broad routing | UI-1/UI-8 | Confirm target ownership, expiry, entitlement, and fallback rules. | open |
| RISK-006 | Notification routing | privacy/safety | Push or in-app routing may reveal sensitive content on shared devices. | Queue contract reserves sensitive preview policy; keep notification copy generic until routing policy lands. | privacy/product/safety | placeholder allowed | UI-8 | Define channels, quiet hours, worker delivery, read/failure transitions, and sensitive previews. | open - Phase 1 partial |
| RISK-007 | Admin dashboards | privacy/security | Overbroad admin screens may expose sensitive user, health, or financial data. | Audit/security/search index routes are guarded; dashboard scopes remain placeholders. | security/privacy/product | blocks release | UI-8 | Confirm role scopes, audit log persistence, export limits, and payment/verification read rules. | open |
| RISK-008 | Payout review | payments/legal | Creators need clear pending, rejected, and resubmitted states. | Payouts mirror to Prisma; show review states without promising timing. | payments/legal/product | blocks payout UX | UI-6 | Confirm reviewer-owned payout lifecycle, appeal path, and copy. | open - Phase 1 partial |
| RISK-009 | Appeals | trust/legal | Rejected users or creators may lack a clear correction path. | Include appeal placeholder and evidence states. | legal/trust/product | blocks final appeals | UI-7/UI-8 | Confirm appeal SLA, evidence rules, and outcomes. | open |
| RISK-010 | Healthcare directories | clinical/trust | Outdated facility or professional data may mislead users. | Display verification and stale-data states. | clinical/legal/product | blocks final directory copy | UI-7 | Confirm directory source, freshness, and disclaimers. | open |
| RISK-011 | NextGen | safeguarding/privacy | Teen wellness flows require stricter entitlement and content controls. | Gate access and avoid unnecessary data collection; generic consent/guardian schema does not approve access. | safeguarding/legal/product | blocks release | UI-3 | Define access, content eligibility, consent scopes, and safety routing. | open - review gated |
| RISK-012 | Parental consent | safeguarding/legal | Consent may be missing, stale, or revoked without clear UI. | Generic `ConsentGrant` create/revoke exists; show policy-pending consent state. | safeguarding/legal/privacy | blocks release | UI-3/UI-8 | Confirm parent-specific records, renewals, revocation, retention, and audit. | open - review gated |
| RISK-013 | Crisis escalation | safeguarding/clinical | A dead-end escalation control can harm trust and safety. | Non-final safety information only. | safeguarding/clinical/product | blocks release | UI-4/UI-8 | Confirm destination, SLA, and event contract. | open |
| RISK-014 | Prescriptions | clinical/legal | UI could imply fulfillment, diagnosis, or treatment certainty. | Read-only lifecycle language with clinician-only actions. | clinical/legal/product | blocks release | UI-7 | Confirm prescription states and copy boundaries. | open |
| RISK-015 | Herbal regulatory wording | regulatory/legal | Product copy could imply unapproved claims. | Use neutral regulatory-status labels only. | legal/product/clinical | blocks final storefront copy | UI-6/UI-7 | Confirm allowed labels and claim review process. | open |
| RISK-016 | DMs | privacy/safety | Direct messages can enable harassment, unsafe outreach, or unwanted contact. | Require block, report, rate-limit, and notification states. | safety/privacy/product | blocks release | UI-8 | Confirm DMs contract and abuse controls. | open |
| RISK-017 | Health content | clinical/legal | Content may be mistaken for medical advice. | Separate education, discovery, consultation, and prescription surfaces. | clinical/legal/product | blocks release | UI-3/UI-7 | Confirm review states and disclaimer boundaries. | open |
| RISK-018 | Financial flows | payments/legal | Wallet, Tips, checkout, refunds, and payouts require exact state handling. | Wallet/payment Prisma mirrors exist; use pending/review states and neutral provider copy until durable semantics are approved. | payments/legal/product | blocks release | UI-6 | Confirm transactional ledger source, ownership scopes, reconciliation, refund, dispute, and provider callback tests. | open - Phase 1 partial |
| RISK-019 | Korapay/Paystack availability | payments/product | Provider outages or retries could confuse payment status. | Name only Korapay/Paystack; signature/idempotency helpers exist; provider-unavailable states remain neutral. | payments/product | placeholder allowed | UI-6 | Confirm provider fallback, outage, retry, and status copy. | open - Phase 1 partial |
| RISK-020 | Support anonymity | privacy/safeguarding | Users may misunderstand who can see identity in support spaces. | Participant-safe identity hiding by default. | privacy/safeguarding/product | blocks release | UI-4 | Confirm role claims and moderator visibility. | open |
| RISK-021 | Storefront Tips boundary | payments/legal | Users may think stores can receive Tips. | Backend rejects store/storefront Tips; storefront screens omit Tipping controls. | payments/legal/product | placeholder allowed | UI-6 | Confirm no-store-Tips enforcement copy and audit expectations. | open - Phase 1 partial |
| RISK-022 | Video consultation | clinical/privacy | Session connection or device failures may interrupt care. | Show waiting, retry, consent, and failed states; generic consent guard does not define clinical consent. | clinical/privacy/product | blocks release | UI-7 | Confirm session metadata, clinical consent, and fallback workflow. | open |

## Approval Rule

Do not mark any item approved unless reviewer, source, date, scope, and expiry or next-review point are recorded. Phase 1 source evidence may be cited as implementation progress, not reviewer approval.

## Canon Rule

- Vively is the women's wellness district.
- Payment provider copy may mention only Korapay and Paystack.
- Monetization copy must use Tips/Tipping only.
