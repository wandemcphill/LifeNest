# LifeNest engineering backlog

Updated: 2026-12-09. Canonical tree: `LN-nextgen`.

Status values: uninvestigated, confirmed, in progress, tested, merged, blocked, deferred.

Do not mark an item tested until the named test has been run. Do not drop partial unique indexes `Consultation_professional_active_slot_key` or `PrescriptionDispenseReservation_active_prescription_key`.

## This cycle

| ID | Domain | Severity | Status | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| LN-101 | Search | P0 | merged | `SearchService` indexed two fictional listings in memory and ignored `SearchDocument`. | Merged in PR 65. `search-honesty.spec.ts`. |
| LN-102 | Profiles | P0 | merged | `UserService.ensureProfile` invented a display name, 2104 followers, and 182 subscribers. | Merged in PR 66. Follower counts stay 0. Postgres spec is in CI. |
| LN-103 | Districts | P1 | merged | Mobile district choice did not call the owner-guarded district route. | Merged in PR 66. `DistrictMembership` migration `20261207230000_district_membership`. |
| LN-104 | Creator role | P1 | merged | Unpaid rental and creator-economy posts could grant hosting or record a tip. | Merged in PR 66 and PR 68. Hosting stays false. `creator-economy-authz.spec.ts`. |
| LN-105 | Admin escrow | P1 | merged | Protected-transaction monitor copied the ledger amount into the gateway amount and invented risk. | Merged in PR 67. Rows require stored ledger and gateway amounts. |
| LN-106 | Admin refunds | P1 | merged | `finance.initiateRefund` was unused. | Merged in PR 67. Finance requests a refund and shows the returned record. |
| LN-107 | Verification appeal | P1 | merged | Follow-up always posted a creator identity document. | Merged in PR 67. Follow-up uses the loaded subject and credential. |
| LN-108 | Replays | P1 | merged | `processReplay` assigned 240p, 480p, and 720p without renditions. | Merged in PR 68. A playable URL can be ready with no invented qualities. `local://` stays unavailable. |
| LN-109 | Notifications | P1 | merged | Credential and visit reminders used fire-and-forget `enqueue`. Push jobs reported a placeholder success. | Merged in PR 68. Those reminders use `enqueueDurable`. A push job with no device token ends failed. |
| LN-110 | Schema | P1 | merged | Partial unique indexes exist in SQL only. | Merged in PR 65. Canon rejects a migration that drops them. |

## Deferred

| ID | Domain | Severity | Status | Reason |
| --- | --- | --- | --- | --- |
| LN-201 | Email, SMS, push | P1 | merged | Provider delivery returns sent false unless Resend, SendGrid, Twilio, or FCM accepts the message. | Merged in PR 100. `channel-and-transfer-fail-closed.spec.ts`. |
| LN-202 | Paystack and Korapay transfers | P1 | merged | Withdrawal can request a live transfer. Missing secret keys fail before the wallet debit. | Merged in PR 100. `provider-transfer.ts`. |
| LN-203 | LiveKit egress | P1 | merged | Room recording asks LiveKit egress and records when it was not started. | Merged in PR 100. `livekit-egress.ts`. |
| LN-204 | OpenSearch | P2 | merged | Search uses OpenSearch only when `OPENSEARCH_URL` is set and the query succeeds. Otherwise Postgres results stay in place. | Merged in PR 100. `opensearch.ts`. |
| LN-205 | Lab and pharmacy admin pages | P2 | merged | Hospital review exists. Lab and pharmacy review routes had no admin page. | Merged in PR 70. Laboratories and pharmacies pages call the existing review routes. |
| LN-206 | Settings sessions and devices | P2 | merged | Auth device and session routes exist. Settings did not call them. | Merged in PR 70. Settings lists trusted devices and sessions and can revoke them. |
| LN-207 | Storefront follow and ratings | P2 | merged | Follower and rating routes exist. Storefront screens did not call them. | Merged in PR 70. Catalog follow and 1-5 rating call the storefront routes. |
| LN-208 | Ranked search client | P2 | merged | `POST /search/ranked` exists. The routed search panel called `GET /search` only. | Merged in PR 70. The search panel posts the ranked search. |
| LN-209 | Person follow graph | P2 | deferred | No member follow-graph model. Do not invent one. |
| LN-210 | Youth, guardian consent, crisis, prescription, herbal claims | P0 | merged | Guardian review can be saved as pending and does not grant consent. Crisis, prescription, and herbal catalog screens stay mounted. Search still does not invent an approved herbal storefront. | Merged in PR 100. Parent settings and `/support/crisis` remain the member paths. |

## In progress

| ID | Domain | Severity | Status | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| LN-211 | Verification review actions | P2 | merged | Admin verifications only approved or rejected. Suspend, revoke, and expire exist on the API. | Merged in PR 72. Buttons follow the allowed status transitions. |
| LN-212 | Admin audit log | P2 | merged | `GET /audit` is admin-only and had no page. | Merged in PR 72. Audit page lists returned events or an empty state. |
| LN-213 | Escrow dispute transitions | P2 | merged | Dispute rows had no call to `POST /protected-transactions/disputes/:id/transitions`. | On main at c7c4a23. The monitor sends a chosen recorded status and reloads. |
| LN-214 | Admin escrow release | P1 | merged | `POST /protected-transactions/:id/release` with `admin_override` was unused. | Merged in PR 75. Monitor sends PIN via `x-lifenest-pin` and reloads. |
| LN-215 | Verification list route | P1 | merged | Verifications page GETed POST-only `/verification/requests`. | Merged in PR 75. Page uses `GET /verification` and shows `GET /verification/expiring`. |
| LN-216 | Refund list and accounting | P2 | merged | `listRefunds`, `getRefund`, and `getRefundAccounting` were unused. | Merged in PR 75. Finance lists refunds and looks up detail or accounting. |
| LN-217 | Admin user sessions | P1 | merged | `listUserSessions` / `revokeUserSessions` and `GET /users` had no admin page. | Merged in PR 77. `/users` lists profiles and revokes refresh sessions. |
| LN-218 | Admin dispute evidence | P1 | merged | `createDisputeEvidenceUploadIntent` was unused; DTO lacked required `sha256`. | Merged in PR 77. Dispute rows create an upload intent only. |
| LN-219 | Mobile dispute evidence | P1 | merged | Mobile repository method was unused on the dispute surface. | Merged in PR 77. Screen requires dispute id and SHA-256. |
| LN-220 | Escrow timeout run | P2 | merged | `POST /protected-transactions/timeouts/run` client method was unused. | Merged in PR 77. Monitor reports expired and auto-released counts. |
| LN-221 | No-checkout detection | P2 | merged | `POST /visit-safety/no-checkout/run` had no admin control. | Merged in PR 77. Escalations runs detection and reloads sessions. |
| LN-222 | Verification subject trust | P1 | merged | `GET /verification/subjects/:subjectType/:subjectId/trust` was unused on the verifications page. | Merged in PR 79. Per-row Load trust shows returned fields only. |
| LN-223 | Fee tiers and policies | P2 | merged | `listFeeTiers` and `listPolicies` were unused. | Merged in PR 79. Read-only panels on protected transactions. |
| LN-224 | Room detail | P2 | merged | `rooms.getRoom` was unused when selecting a room. | Merged in PR 79. Room select loads `GET /rooms/:id` with replays. |
| LN-225 | Admin trust signals | P2 | merged | `protectedTransactions.trustSignals` was unused. | Merged in PR 79. Escrow rows load signals on demand. |
| LN-226 | Mobile ledger integrity | P2 | merged | `WalletRepository.verifyLedgerIntegrity` was unused. | Merged in PR 79. Admin dashboard shows valid/checkedAt/failures. |
| LN-227 | Verification transitions | P1 | merged | Admin verifications used a local action map; `allowedTransitions` and `resubmit` were unused. | Merged in PR 81. Buttons come from allowed next statuses; rejected/expired can resubmit. |
| LN-228 | Payout detail | P2 | merged | Admin `finance.getPayout` was unused. | Merged in PR 81. Finance looks up a payout by id or reference. |
| LN-229 | Replay jobs | P2 | merged | Mobile `listReplayJobs` and `workerProcessReplay` were unused. | Merged in PR 81. Replay detail lists jobs and can process one. |
| LN-230 | Room replays | P2 | merged | Mobile `listRoomReplays` was unused on the room screen. | Merged in PR 81. Room detail lists returned replays. |
| LN-231 | Visit GPS log | P2 | merged | Mobile `logGps` was unused next to check-in. | Merged in PR 81. Optional lat/lng/accuracy after a visit session exists. |
| LN-232 | Verification detail | P1 | merged | Admin `verification.get` was unused. | Merged in PR 83. Load detail shows returned fields only. |
| LN-233 | Credential document status | P2 | merged | Admin `updateCredentialDocumentStatus` was unused. | Merged in PR 83. Document status updates when detail returns document ids. |
| LN-234 | Moderation text probes | P2 | merged | Admin analyze / medical-misinformation / healthcare-marketplace were unused. | Merged in PR 83. Text probes show returned assessment fields. |
| LN-235 | Manual wallet credit | P1 | merged | `POST /wallets/:accountId/credits` had no admin client or finance UI. | Merged in PR 83. Finance records a ledger credit with required reference. |
| LN-236 | Storefront my orders | P2 | merged | Mobile `listMyOrders` was unused. | Merged in PR 83. Storefront directory lists returned orders. |
| LN-237 | Search index policy | P2 | merged | Mobile `listSearchableEntities` and `getIndexingPolicy` were unused. | Merged in PR 83. Search panel loads returned entities and policy. |
| LN-238 | Payment transactions | P1 | merged | Admin had no client or UI for `GET /payments/transactions`. | Merged in PR 85. Finance lists returned payment transactions. |
| LN-239 | Wallet account and ledger | P1 | merged | Admin wallet account/ledger reads were unused on finance. | Merged in PR 85. Finance looks up account and ledger by id. |
| LN-240 | Webhook receipts | P1 | merged | Webhook receipt list, summary, and idempotency status had no admin UI. | Merged in PR 85. Finance shows receipts, summary, and idempotency lookup. |
| LN-241 | Escrow detail | P2 | merged | `protectedTransactions.get` was unused on the escrow monitor page. | Merged in PR 85. Escrow detail lookup shows returned fields only. |
| LN-242 | Hospital detail | P2 | merged | `hospitals.get` was unused on the hospitals page. | Merged in PR 85. Load detail shows returned hospital fields. |
| LN-243 | Creator upload metadata | P2 | merged | `submitCreatorUploadMetadata` was unused next to moderation text probes. | Merged in PR 85. Metadata-only probe shows returned submission fields. |
| LN-244 | Slot hold readiness | P1 | merged | `checkSlotHoldReadiness` and `createSlotHold` were unused on booking. | Merged in PR 87. Book consultation checks readiness and creates a hold before booking. |
| LN-245 | Visit safety logs | P2 | merged | Mobile `visitSafetyLogs` was unused next to GPS logging. | Merged in PR 87. Visit safety Load logs shows returned rows only. |
| LN-246 | Health Vault policy | P2 | merged | `HealthVaultRepository.fetchPolicy` was unused on the shell. | Merged in PR 87. Shell loads and shows returned policy fields. |
| LN-247 | Health Vault creates | P2 | merged | saveReel / saveAiExplanation / addReportMetadata / addMilestone were unused. | Merged in PR 87. Metadata-only create forms refresh from the API. |
| LN-248 | Notification delivered | P2 | merged | `markDelivered` was unused on notification open. | Merged in PR 87. Open marks delivered then read. |
| LN-249 | Report interpretation get | P2 | merged | `fetchReportInterpretation` was unused; screen only created. | Merged in PR 87. `interpretationId` query loads GET by id. |
| LN-250 | Escrow quote preview | P2 | merged | Admin `protectedTransactions.quote` was unused. | Merged in PR 89. Protected transactions shows a dry-run quote preview only. |
| LN-251 | Verification submit intake | P1 | merged | Admin `verification.submit` was unused. | Merged in PR 89. Verifications intake requires subject id and reloads via get. |
| LN-252 | Verification mine | P2 | merged | Admin `verification.mine` was unused. | Merged in PR 89. Filed by me lists returned rows with stripped evidence/notes. |
| LN-253 | Consultation booking | P0 | merged | Booking created a slot hold and then booked without `holdId`, so the new hold made the slot unavailable. A failed booking also left the hold in place. | Merged in PR 91. The book request sends the hold id. A booking failure releases that hold. `healthcare-marketplace.spec.ts` and `book_consultation_slot_hold_test.dart` passed in CI. |
| LN-254 | Laboratory detail | P2 | merged | `GET /medical/laboratories/:id` had no admin client or page. | Merged in PR 92. Laboratories Load detail shows the returned laboratory fields only. Admin production build passed in CI. |
| LN-255 | Pharmacy detail and resubmit | P1 | merged | Pharmacy verification get and resubmit were unused. Rejected rows had no transition, while the API allows resubmit from rejected or expired. | Merged in PR 92. Load detail shows returned verification fields and review statuses, without evidence or notes. Resubmit sends an empty body and keeps stored licenses. |
| LN-256 | Protected action PIN | P0 | merged | Consultation start, complete, intake, notes, tests, attachments, prescription issue and cancel, and escrow release call PIN-protected routes without `x-lifenest-pin`. | Merged in PR 93. Those actions ask for the 4-digit account PIN and send it as `x-lifenest-pin`. Cancelling the prompt does not call the route. Flutter CI passed, including `security_pin_header_test.dart`. |
| LN-257 | Escrow release code | P1 | merged | Creating a release challenge copied the one-time secret into the release-code field. | Merged in PR 95. The field stays empty. The secret or QR payload stays visible. Release waits for a typed code and the account PIN. `escrow_release_code_test.dart` passed in CI. |
| LN-258 | Notification delivery failure | P1 | merged | Opening an alert swallowed a failed delivery ack and still marked it read. `POST /notifications/:id/failed` was admin-only, so the member could not record that failure. | Merged in PR 96. A failed delivery calls `markFailed` with `delivery_ack_failed` and does not mark read. The owner, a moderator, or an admin can record delivered or failed. `notifications_screen_test.dart` passed in CI. |
| LN-259 | Credential upload intent | P1 | merged | Admin `verification.createCredentialUploadIntent` was unused, and its client type omitted required `sha256` and `mimeType`. | Merged in PR 97. Verifications creates a private intent from subject id, SHA-256, and MIME type. The page shows returned document and upload fields and says the file was not uploaded. Admin production build passed in CI. |
| LN-260 | Fee tiers and policies | P1 | merged | Fee tiers and policies were read-only. `configureFeeTiers` replaces the whole table, and `upsertPolicy` writes one policy. | Merged in PR 98. Admin forms send only entered values. A fee submit says it replaces every stored tier. A policy submit does not change other policies. Admin production build passed in CI. |
| LN-261 | Admin OTP | P1 | merged | Admin login did not call the OTP routes. | Merged in PR 100. Request and verify call the API. A code is described as delivered only after the API accepts it. Password sign-in still works when delivery is not configured. |
| LN-262 | Wallet withdrawal | P1 | merged | `withdraw` was unused and did not send a PIN or idempotency key. | Merged in PR 100. The wallet screen submits the amount, PIN, and idempotency key. A Paystack or Korapay transfer is requested only with bank details, and missing keys fail before the debit. |
| LN-263 | License review intake | P0 | merged | `verifyProfessionalLicense` and `verifyHospital` auto-approved a demo subject when the license or registration number was missing. | Merged in PR 102. License and hospital registration require real ids and numbers, store a submitted review, and return `verified: false`. `license-review-intake.spec.ts` passed in CI. |
| LN-264 | Recovery credentials | P1 | merged | Recovery update posted the PIN in JSON and had no settings form, so the protected-action guard never saw `x-lifenest-pin`. | Merged in PR 102. Account security sends exactly two questions with the PIN header and shows the returned count without the answers. `recovery_credentials_test.dart` passed in CI. |
| LN-265 | Demo party ids | P0 | merged | Consultation holds and bookings fell back to `professional:demo` and `patient:demo`. Pharmacy submit, verification submit, and credential upload could store `pharmacy:demo`, `subjectType:demo`, or `user:demo`. | Merged in PR 104. Holds and bookings require a real professional and patient. Pharmacy, verification, and credential intake reject a missing or demo id. `party-id-fail-closed.spec.ts` and `book_consultation_slot_hold_test.dart` passed in CI. |
| LN-266 | Admin professionals review | P1 | merged | `GET /medical/professionals` and review/approve/reject/suspend/resubmit endpoints had no admin client or page. | Merged in PR 106. `/professionals` console with table, master-detail inspector, reviewer notes, and confirmation modals. |
| LN-267 | Admin security signals & rate limits | P1 | merged | `GET /security/signals`, `GET /security/signals/:subjectId`, and `GET /security/rate-limits` had no admin client or page. | Merged in PR 106. `/security` console with tabbed telemetry tables and subject risk lookup. |
| LN-268 | Admin audit log filtering & table | P2 | merged | `GET /audit` query filters (`actorId`, `entityType`, `action`, `limit`) and `GET /audit/actors/:actorId` were unused; UI rendered 100 stacked cards. | Merged in PR 106. Filterable data table with click-to-filter actor queries. |
| LN-269 | Admin storefront product approvals | P1 | merged | `PATCH /storefronts/:id/products/:productId/approval` and private admin catalog listing had no admin console. | Merged in PR 106. `/storefronts` console with private catalog review and approval transitions. |
| LN-270 | Mobile rail settings no-op | P1 | merged | Desktop Navigation Rail `Settings` tile in `lifenest_navigation_shell.dart` had an empty `onTap: () {}`. | Merged in PR 107. Wired `onSettingsPressed` in `LifeNestNavigationShell`/`AppShell` to open `/settings` with regression test `app_shell_settings_rail_test.dart`. |
| LN-271 | Admin Clinical Operations Design System & Shell | P0 | merged | Admin console lacked CSS tokens/typography, persistent sidebar shell, confirmation dialogs, and had navigation traps on `verifications`, `moderation`, and `protected-transactions`. | Merged in PR 106. Clinical pine + alabaster design system, persistent sidebar shell, tabbed queues, and master-detail clinical workflows. |
| LN-272 | Mobile Design System & Core Domain UX Transformation | P1 | merged | Flutter design system used pink seed (`#C96A8E`), unloaded `DMSans`, and repetitive colored left-stripe cards across shells. | Merged in PR 107. Deep Clinical Pine (`#0F3D2E`) + Warm Alabaster (`#F6F6F2`) across `packages/design-system`, `apps/mobile`, shell, primitives, and `VivelyHomeScreen`; all 333 Flutter tests green in CI. |
| LN-273 | Mobile static no-op handlers | P2 | merged | Empty `() {}` handlers remained in `fyp_reels_shell`, `commerce_creator_shells`, `healthcare_rooms_shell`, `account_onboarding_shell`, and `onboarding_skeletons`. | Merged in PR 108. Wired live Search & Notifications callbacks in `FypReelsShell` from `AppShell` and eliminated all remaining empty `() {}` handlers across `apps/mobile/lib`. |
| LN-274 | Admin Observability & Ops Analytics Console | P1 | merged | `GET /ops/observability/*` (coverage, metrics, 8 incident detectors) and `GET /analytics/*` (pipeline, report, retention) had no admin client or UI. | Merged in PR 109. Added `observability` and `analytics` API clients plus `/observability` console with tabbed Incident Snapshots, Runtime Metrics & Coverage, and Analytics Pipeline & Retention. |
| LN-275 | Admin Escalations, Rooms & Reports UX Upgrade | P1 | merged | `escalations`, `rooms`, and `reports` pages remained stacked legacy panels without tabs, sticky master-detail splits, status badges, or confirmation dialogs. | Merged in PR 109. Upgraded `/escalations`, `/rooms`, and `/reports` to tabbed master-detail clinical layouts with `StatusBadge`, `CopyableId`, and `AdminConfirmDialog` on no-checkout sweeps and replay archiving. |
| LN-276 | Mobile Signed-Out Landing & Care Surface Redesign | P1 | in_progress | `SignedOutLanding` used a magenta `#9D174D` button, muddy translucent box, 0px-spaced underline inputs, and unconstrained desktop width; District Homes, Care Paper, Health Vault, and Wallet still used zinc/default-blue accents. | Redesigned `SignedOutLanding` as a centered 460px warm alabaster frosted card with Deep Clinical Pine (`#0F3D2E`) CTA and spaced outlined inputs; unified District Homes, Care Paper, Health Vault, and Wallet on the Clinical Pine + Warm Alabaster token system. |
