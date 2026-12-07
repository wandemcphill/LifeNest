# LifeNest engineering backlog

Updated: 2026-12-07. Canonical tree: `LN-nextgen`.

Status values: uninvestigated, confirmed, in progress, tested, merged, blocked, deferred.

Do not mark an item tested until the named test has been run. Do not drop partial unique indexes `Consultation_professional_active_slot_key` or `PrescriptionDispenseReservation_active_prescription_key`.

## This cycle

| ID | Domain | Severity | Status | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| LN-101 | Search | P0 | tested | `SearchService` indexed two fictional listings in memory and ignored `SearchDocument`. | Seeds removed. Approved rows round-trip through `SearchDocument`. Test: `search-honesty.spec.ts` passed locally. |
| LN-102 | Profiles | P0 | tested | `UserService.ensureProfile` invented a display name, 2104 followers, and 182 subscribers. | Display name, bio, avatar, and onboarding persist. Follower counts stay 0. `user-profile-honesty.spec.ts` passed. Postgres spec is in CI. |
| LN-103 | Districts | P1 | tested | Mobile district choice did not call the owner-guarded district route. | `DistrictMembership` migration `20261207230000_district_membership`. Picker and shell call the endpoint. Flutter district tests passed. |
| LN-104 | Creator role | P1 | in progress | Unpaid `POST /users/:id/creator-room-rentals` used to grant `creator`. Creator-economy routes still accept unauthenticated bodies. | User rental now rejects without a settled payment. Creator-economy authorization is still open. |
| LN-105 | Admin escrow | P1 | confirmed | Protected-transaction monitor copies the ledger amount into the gateway amount and invents risk. Reconciliation reports already exist. | Render stored reports or an empty state. |
| LN-106 | Admin refunds | P1 | confirmed | `finance.initiateRefund` is unused. `POST /payments/refunds` is already admin-only. | Call the existing endpoint with a new idempotency key. Do not change the refund state machine. |
| LN-107 | Verification appeal | P1 | confirmed | Follow-up always posts `subjectType: creator` and `credentialType: identity_document`. | Send the loaded request's subject and credential, or block submit. |
| LN-108 | Replays | P1 | confirmed | `processReplay` assigns 240p, 480p, and 720p without a playable object. | Ready only when a stored non-local playback URL exists. |
| LN-109 | Notifications | P1 | confirmed | Some reminders use fire-and-forget `enqueue`. Email, SMS, and push services report success without a provider. | Use `enqueueDurable` for those reminders. A push job with no provider ends failed. |
| LN-110 | Schema | P1 | tested | Partial unique indexes exist in SQL only. | Named in `schema.prisma` and re-asserted by `20261207223000_record_partial_unique_indexes`. Canon rejects a migration that drops them. |

## Deferred

| ID | Domain | Severity | Status | Reason |
| --- | --- | --- | --- | --- |
| LN-201 | Email, SMS, push | P1 | blocked | No provider credentials. Do not report a send that did not happen. |
| LN-202 | Paystack and Korapay transfers | P1 | blocked | Sandbox certification is partial. No live transfer execution in this cycle. |
| LN-203 | LiveKit egress and creator go-live | P1 | deferred | Out of scope until a room-provisioning path exists. Scheduling copy already says live rooms are unavailable. |
| LN-204 | OpenSearch | P2 | blocked | No OpenSearch client in the API. Postgres `SearchDocument` is the index for this cycle. |
| LN-205 | Lab and pharmacy admin pages | P2 | confirmed | Hospital review exists. Lab and pharmacy review routes exist and have no admin page. |
| LN-206 | Settings sessions and devices | P2 | confirmed | Auth device and session routes exist. Settings does not call them. |
| LN-207 | Storefront follow and ratings | P2 | confirmed | Follower and rating routes exist. Storefront screens do not call them. |
| LN-208 | Ranked search client | P2 | confirmed | `POST /search/ranked` exists. The routed search panel calls `GET /search` only. |
| LN-209 | Person follow graph | P2 | deferred | No member follow-graph model. Do not invent one. |
| LN-210 | Youth, guardian consent, crisis, prescription, herbal claims | P0 | deferred | Policy-gated. Do not collect or invent these flows. |
