# Flutter Upload Integration Report

Date: 2026-06-04
Thread: R - Flutter Upload Flow Integration
Status: blocked by missing production storage API contract

## Executive Verdict

Flutter upload wiring cannot be completed safely in this workspace yet.

The required production flow is:

`pick file -> request upload URL -> upload bytes -> complete upload -> persist asset`

The repository currently has storage policy primitives and one credential upload-intent shape, but it does not expose a usable storage API contract for Flutter to upload bytes, complete an upload, verify object persistence, or attach a finished asset to each product surface. Implementing mobile code now would require speculative endpoints or fake success states, which would make production readiness worse.

No Flutter runtime files were changed. This report is the deliverable because the integration is blocked at the API contract and storage-provider layer.

## Storage Architecture Discovered

Backend storage policy exists in `apps/api/src/modules/storage/storage.service.ts`.

Current active behavior:

- The active object storage adapter is unconfigured.
- Superseded Stage 6 state: signed upload intents now return provider-backed URLs when local/R2/S3 configuration is present.
- Superseded Stage 6 state: `StorageService.providerInterface()` reports real local/R2/S3-compatible providers instead of `stub_only`.
- Superseded Stage 6 state: providers report `writesObjects: true`, with local direct writes and S3-compatible server-side SigV4 object execution.
- Remaining gap: Flutter still needs a production upload UX/drill that PUTs bytes, handles retry/progress, refreshes expired signed URLs, and proves completion against live object storage.
- Upload policy names allowed MIME types, buckets, TTL, checksum headers, scan requirement, and moderation requirement, but does not write objects.

The backend also contains future provider adapter code in `apps/api/src/modules/storage/storage.providers.ts`, but no mobile-facing storage controller or route contract was found for general upload intent, byte upload completion, object verification, or asset persistence.

The only contract route found for upload intent generation is:

- `POST /verification/credentials/upload-intents`

That route creates credential document metadata and returns upload policy details, but the returned signed URL is still produced by the unconfigured storage adapter. There is no complete-upload route paired with it.

## API Contract Gaps

Required production API capability | Current status
--- | ---
General upload intent endpoint | Missing
Provider-backed signed upload URL | Missing, current URL is undefined
Required upload headers returned to Flutter | Partial metadata only
Flutter byte upload target | Missing
Upload progress/cancel transport contract | Missing
Complete-upload endpoint | Missing
Object existence/checksum verification | Missing from exposed mobile flow
Asset persistence endpoint per surface | Missing or metadata-only
Playback/download URL refresh | Missing for mobile surfaces
Upload lifecycle state | Not exposed as a durable mobile contract

Absence scan found no `StorageController`, no `MediaController`, no storage/media route controller, no `FileInterceptor`, no `UploadedFile`, no multipart handler, and no `complete upload` route in `apps/api/src` or `packages/contracts/src`.

## Flutter Client Gaps

The shared mobile `ApiClient` is JSON-oriented. It supports `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` with JSON bodies and custom headers, but it does not expose a byte-stream upload API with progress callbacks or cancellation.

No mobile dependency was found for common picker/upload primitives such as `image_picker`, `file_picker`, multipart helpers, or a cancellable upload client. Existing surfaces therefore cannot currently implement the required pick-file and upload-bytes steps without adding a mobile upload transport layer after the backend contract is finalized.

## Surface Matrix

Asset surface | Ready? | Current state | Production blocker
--- | --- | --- | ---
Profile photos | No | Profile/onboarding surfaces use static avatar or placeholder copy. | No picker, no avatar upload intent, no complete route, no persisted asset contract.
Doctor credentials | Partial, not production-ready | Flutter can request `verificationCredentialUploadIntents`; backend creates credential document metadata. | Returned signed URL is stubbed, no bytes are uploaded, no complete route verifies object persistence.
Consultation attachments | No | Backend consultation models persist `objectKey` and signed URL metadata/access grants. | Flutter has no real attachment upload path and API has no upload-intent/complete flow for clinical attachments.
Chat attachments | No | Chat screen/gateway behavior is text-centric. | No attachment field contract, no storage intent, no byte upload, no completion/persistence flow.
NestReel videos | No | Creator Studio is intentionally metadata-only and shows media upload deferred. | No reels media asset lifecycle, upload intent, scan/transcode completion, or attach-approved-media route.
NestReel thumbnails | No | Feed uses `thumbnailTone`, not a real uploaded/generated thumbnail asset. | No thumbnail upload/generation endpoint or persisted thumbnail asset contract.
Room assets | No | Live/room surfaces use room state, token, and replay metadata concepts. | No storage upload/complete flow for room assets or recordings from Flutter.
Images | No | No general image upload path was found. | Missing shared image upload contract and mobile byte upload transport.
Video | No | NestReel and room video are not wired to object storage from Flutter. | Missing media upload lifecycle, storage URL, scan, transcode, and completion flow.
Audio | No | Room audio request flows are participation controls, not stored audio uploads. | Missing audio asset upload contract and persistence flow.
Attachment | No | Health Vault and consultation flows carry metadata-only records. | Missing file-body storage and verified object persistence.

## Required Flow Viability

Step | Viable now? | Notes
--- | --- | ---
Pick file | No | No production picker dependency or shared picker abstraction found.
Request upload URL | Partial | Only credential upload-intent route exists; it returns a stubbed signed URL.
Upload bytes | No | No usable signed URL and no mobile upload transport with progress/cancel.
Complete upload | No | No route found to confirm object existence, checksum, size, MIME type, and owner binding.
Persist asset | Partial metadata only | Credentials and clinical attachment models can store metadata, but object persistence is not verified.

## UX Requirement Status

Requirement | Status
--- | ---
Upload progress | Blocked; no byte upload transport or object upload route.
Cancel upload | Blocked; no cancellable upload abstraction.
Retry upload | Blocked; no upload attempt model or complete-upload idempotency contract.
Failure state | Partial; existing metadata screens have calm fallback states, but not real upload failure states.
Success state | Blocked; success cannot be truthful without verified object persistence.

## Remaining Mocks And Metadata-Only Paths

- Creator Studio still uses metadata-only submission and the user-facing state `Media upload deferred`.
- Creator upload moderation models include `defer_media_upload`.
- Health Vault policy reports `fileBodiesStored: false`.
- Health Vault report interpretation routes create metadata-only requests.
- NestReel feed data can parse optional `mediaUrl`, but current mobile fallback content uses tone/static preview data rather than uploaded video assets.
- NestReel thumbnails are represented as `thumbnailTone`, not uploaded thumbnail files.
- Doctor credential upload-intent tests use mocked signed URL details, while the real backend adapter returns no usable URL.
- Profile setup and account surfaces use avatar placeholders/static affordances.
- Chat surfaces do not expose attachment upload behavior.
- Room/live surfaces do not expose stored asset upload behavior from Flutter.

## Why No Flutter Implementation Was Added

Adding Flutter code without the backend contract would require hard-coding speculative endpoints such as a general storage intent route, a direct `PUT` URL, and a completion endpoint. It would also require inventing request/response shapes for ownership binding, checksum verification, scan state, moderation state, retry semantics, and persisted asset attachment.

That would violate this thread's production-readiness objective. A fake upload path could pass local UI tests while still failing on first deployment because the mobile client has not proved byte upload, retry/progress, signed URL refresh, or completion verification against live object storage.

## Backend Dependency For Thread A/C

Thread A/C needs to provide the canonical production contract before Flutter can be wired:

1. Authenticated upload intent API per allowed asset type.
2. Provider-backed signed upload URL with required headers and expiration.
3. Mobile-safe response shape that does not leak internal object storage details unnecessarily.
4. Flutter byte upload target expectations, including checksum header behavior.
5. Complete-upload API that verifies object existence, owner binding, MIME type, size, checksum, scan requirement, and moderation requirement.
6. Durable asset record and lifecycle states.
7. Surface-specific attachment APIs for avatar, credentials, consultations, chat, NestReel video, NestReel thumbnail, and room assets.
8. Retry/idempotency semantics for upload intent and complete-upload.
9. Playback/download URL refresh policy for approved assets.
10. Fail-closed behavior when storage is unconfigured.

After that lands, Flutter should add a shared upload client that supports:

- file picking
- upload progress
- cancellation
- retry with stable upload attempt identity
- failure and success states
- no offline queuing for sensitive or financial upload-adjacent actions
- surface-specific asset persistence after completion

## Validation Results

Command | Result
--- | ---
`flutter analyze` from `apps/mobile` | Passed. No issues found. Runtime: 597.5s.
`flutter test` from `apps/mobile` | Passed. 177 tests passed.

## Final Readiness Assessment

Upload integration readiness: Fail.

This is a production blocker, not a mobile-only TODO. Flutter cannot honestly wire every upload surface until the storage API exposes a real provider-backed upload lifecycle. Existing fail-closed metadata-only behavior should remain in place until the backend storage contract is available.
