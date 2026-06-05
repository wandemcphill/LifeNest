# Flutter Storage Certification

Date: 2026-06-04
Thread: U - Flutter Storage Integration
Status: storage lifecycle wired and tested; some shell UI attach points remain gated

## Certification Summary

Flutter now has a shared storage lifecycle client for the backend storage API:

`request upload URL -> upload bytes -> complete upload -> persist StorageAsset -> request download URL`

The implementation is repository-level and does not change product business rules. NestReel publication remains moderation-gated, clinical attachment metadata still goes through the consultation attachment endpoint, and thin shell screens were not expanded into new healthcare workflows.

Production readiness score: 82/100.

The score is not 100 because several current Flutter screens are still preview shells without platform file-picker UI, and chat/NestReel still need final domain-specific asset attachment contracts beyond StorageAsset persistence.

## Screens Audited

Screen or surface | Files audited | Storage result
--- | --- | ---
Profile photos | `apps/mobile/lib/features/profile/profile_screen.dart` | Storage lifecycle added through `ProfileStorageRepository.uploadProfilePhoto`.
Doctor credentials | `apps/mobile/lib/features/medical/ui/provider_marketplace_screen.dart`, `apps/mobile/lib/features/medical/data/provider_marketplace_repository.dart` | Credential documents now use `credential_document` StorageAsset upload.
Consultation attachments | `apps/mobile/lib/features/consultations/screens/consultation_room_screen.dart`, `apps/mobile/lib/features/consultations/ui/healthcare_rooms_shell.dart` | Attachment upload repository persists StorageAsset, then writes clinical attachment metadata.
Chat attachments | `apps/mobile/lib/features/chat/screens/chat_screen.dart` | Chat attachment upload repository persists `chat_attachment` StorageAsset and obtains a download URL.
NestReel videos | `apps/mobile/lib/features/creator_studio/screens/creator_studio_screen.dart`, `apps/mobile/lib/features/creator_studio/data/creator_upload_moderation_repository.dart` | Video upload helper persists `nestreel_video` StorageAsset while preserving moderation gates.
NestReel thumbnails | Creator Studio and NestReel feed data surfaces | Thumbnail upload helper persists `nestreel_thumbnail` StorageAsset.
Room recordings | `apps/mobile/lib/features/live/data/replay_repository.dart`, room shell surfaces | Added `room_recording` upload helper as an audited extra.

## Upload Flows Verified

Shared lifecycle implemented in:

- `apps/mobile/lib/core/storage/storage_repository.dart`
- `apps/mobile/lib/core/storage/storage.dart`

Verified behavior:

- Requests `POST /storage/upload-url`.
- Computes SHA-256 over selected bytes.
- Sends object bytes to the signed URL using the returned method and required headers.
- Propagates `content-type` and `x-amz-checksum-sha256`.
- Emits upload progress events.
- Supports cancellation through `StorageUploadCancelToken`.
- Calls `POST /storage/complete` only after object upload succeeds.
- Calls `GET /storage/download-url` after completion when download URL refresh is requested.
- Maps expired signed URLs to `StorageUploadUrlExpiredException`.
- Maps cancelled uploads to `StorageUploadCancelledException`.
- Maps upload timeouts to `StorageUploadTimeoutException`.
- Maps complete-upload API failures to `StorageUploadCompleteException`.

Surface-specific flow verification:

- Profile photo: `avatar` upload, public visibility, download URL refresh, then `PATCH /users/:id` with `avatarUrl`.
- Doctor credential: `credential_document` upload, private visibility, metadata carries subject and credential type.
- Consultation attachment: `consultation_attachment` upload, private visibility, then `POST /consultations/:id/attachments` with object key, checksum, MIME type, size, and StorageAsset metadata.
- Chat attachment: `chat_attachment` upload, private visibility, StorageAsset persistence, download URL refresh.
- NestReel video: `nestreel_video` upload, private visibility, submission metadata preserved.
- NestReel thumbnail: `nestreel_thumbnail` upload, private visibility, submission metadata preserved.
- Room recording: `room_recording` upload, private visibility, room/recording metadata preserved.

## Download URL Usage

Download URL refresh is now part of the shared `StorageRepository.uploadBytes` and `uploadFile` flow.

Verified by tests:

- The repository calls `LifeNestApiEndpoints.storageDownloadUrl`.
- Surface repositories receive `StorageDownloadUrlResponse`.
- Profile avatar persistence uses the returned download URL as the profile `avatarUrl`.
- Private asset flows can request signed download URLs without exposing raw object storage details in UI code.

## Failure Handling

Failure | Implemented behavior | Test coverage
--- | --- | ---
Expired URL | HTTP 401/403 object upload response maps to `StorageUploadUrlExpiredException`. | `storage_repository_test.dart`
Upload cancelled | Cancellation token stops before complete-upload and raises `StorageUploadCancelledException`. | `storage_repository_test.dart`
Upload timeout | Object upload `TimeoutException` maps to `StorageUploadTimeoutException`. | `storage_repository_test.dart`
Complete failure | API failure after object upload maps to `StorageUploadCompleteException`. | `storage_repository_test.dart`

## Remaining Mock Paths

- `ProfileScreen` still renders a static avatar preview; the storage-backed repository is ready, but no full picker UI was added to the shell.
- `ProviderMarketplaceScreen` still displays credential summaries rather than a full credential picker/uploader workflow.
- `CreatorStudioScreen` still shows metadata-first moderation copy; this remains correct because backend moderation still treats creator upload submission as metadata-only and keeps publication locked.
- `ChatScreen` is still a simple message-list shell; storage-backed chat attachment upload exists, but there is no final chat message attachment send endpoint in the audited code.
- Health Vault still contains metadata-only report paths and `fileBodiesStored: false`; Health Vault was audited as a remaining mock path but was not part of the required verification list.
- Room recording backend can still fall back to `local://rooms/...` when no uploaded source is supplied; Flutter now has `room_recording` storage upload support, but room stop/save wiring remains a domain integration step.

## Remaining Blockers

1. Platform file-picker UI is not present in the audited shell screens. The storage layer supports file/byte upload, but user-facing picker controls still need product-specific UX decisions.
2. Chat needs a domain endpoint to attach a completed `StorageAsset` to a chat message.
3. NestReel needs a domain endpoint to attach approved `nestreel_video` and `nestreel_thumbnail` assets to a post-review submission without bypassing moderation.
4. Doctor credential upload now persists `StorageAsset`, but verification submission still needs an explicit link from completed StorageAsset to verification request where required by the backend workflow.
5. Download URL refresh is available, but playback/display widgets still need to call it when rendering private media assets.

## Validation Results

Command | Result
--- | ---
`flutter pub get` | Passed; added `crypto 3.0.7` and `typed_data 1.4.0`.
`flutter test test/storage_repository_test.dart test/flutter_storage_surface_integration_test.dart` | Passed; 11 targeted storage tests.
`flutter analyze` | Passed; no issues found in 333.1s.
`flutter test` | Passed; 188 tests.

## Final Assessment

Storage integration is certified at the Flutter repository/client layer.

The app can now request upload URLs, upload bytes, complete uploads, persist StorageAsset references, request download URLs, and handle the required turbulence states. It is not yet fully certified at the end-user screen layer because several current screens are still shell previews and some domain-specific attachment contracts are not present in Flutter-facing workflows.
