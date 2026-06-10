# Storage Readiness Report

Date: 2026-06-04

Scope: THREAD O audit of LifeNest upload, media, avatar, video, image, audio, attachment, creator media, consultation attachment, and chat attachment readiness from Flutter through API and persistence. This is a production-readiness validation only. No storage implementation or feature work was added.

## Superseded Stage 6 Update

This report is retained as the historical pre-implementation audit. Current source state has moved past the stub-only verdict: `StorageService` now exposes local, R2, and S3-compatible providers; local storage supports HMAC upload/download plus direct byte writes; R2/S3 providers support SigV4 signed URL intents and server-side SigV4 object PUT/GET/DELETE for worker media execution; media scan/transcode/manifest/quarantine/delete gates are wired at source level. Use `docs/MEDIA_STORAGE_HARDENING.md` and `docs/nestreel/media-upload-readiness.md` for the current readiness map.

Remaining storage launch blockers are no longer "no signer/no writer"; they are live credential/bucket/CDN certification, production scanner/codec validation, provider object verification drills, mobile upload UX, and feed-publication transaction evidence.

## Executive Verdict

Production storage readiness: FAIL.

Uploads do not currently work end to end. LifeNest has metadata contracts, object-key generation, upload policy fields, moderation gates, and durable clinical/credential metadata persistence. It does not have a real R2/S3 signer, object writer, upload endpoint, download endpoint, object existence verification, CDN URL persistence, or Flutter byte-upload path.

The current system matches Case 2: stub storage and metadata-only flows.

## Validation Commands

```powershell
npm run check:api:direct
```

Result: passed, 192 tests passed.

```powershell
flutter test
```

Run from `apps/mobile`.

Result: passed, 177 tests passed.

Storage-relevant passing coverage included credential upload intent metadata, creator upload metadata-only locks, Health Vault metadata-only behavior, clinical attachment governance/access rules, room media token fail-closed behavior, and placeholder media/replay behavior. These tests confirm safe metadata behavior; they do not prove real file upload capability.

## Storage Architecture Discovered

Central storage surface:

- `apps/api/src/modules/storage/storage.service.ts`
- `StorageService` exposes upload policy, signed URL policy, object-key generation, and upload intent helpers.
- The provider adapter is always `UnconfiguredObjectStorageProvider`.
- `providerInterface()` reports `signing: 'stub_only'` and `writesObjects: false`.
- `createSignedUrlIntent()` returns `status: 'provider_not_configured'` and `url: undefined`.
- Object storage env vars are read for policy labels, buckets, TTLs, and credential presence, but no R2/S3 SDK client is wired.

API exposure:

- No `StorageController` was found.
- No `MediaController` was found.
- No multipart upload handlers were found.
- No `FileInterceptor`, `UploadedFile`, `multer`, form-data, local disk write, object-store put, object-store get, or presigned URL implementation was found.

Mobile exposure:

- `apps/mobile/pubspec.yaml` has no `image_picker`, `file_picker`, object-storage SDK, multipart upload dependency, or platform file picker dependency.
- Mobile repositories request metadata/upload-intent records where available.
- No repository was found that uploads bytes to object storage with PUT/multipart/body streams.
- `ApiClient.put()` exists as generic JSON plumbing, but upload repositories do not use it for file/object bytes.

Persistence:

- Credential documents persist metadata fields such as `objectKey`, `sha256`, `mimeType`, and status.
- Consultation clinical attachments persist durable metadata and access grants.
- NestReel persists optional `mediaUrl`, but no upload creation path writes it.
- Replays are process-local metadata/queue records unless external callers supply `sourceUrl`.
- Health Vault explicitly stores report metadata only and sets `fileBodiesStored: false`.

## Real vs Stub Status

### Case 1: Real Storage

Expected path:

```text
Flutter file picker
-> API upload intent
-> real signed R2/S3 URL
-> Flutter PUT/multipart bytes
-> object store write succeeds
-> API verifies object/checksum/MIME/size
-> persisted object URL/object key
-> retrieval/download URL
```

Status: not implemented.

Missing pieces:

- Flutter file selection and byte upload.
- Real R2/S3 signing adapter.
- Upload URL route that returns a usable URL.
- Object write verification.
- Object retrieval/download URL route.
- Checksum, MIME, size, malware, and moderation completion lifecycle.
- CDN/public delivery path for approved media.
- Durable media asset lifecycle table for general media/NestReel videos.

### Case 2: Stub Storage

Observed path:

```text
Flutter metadata request, where present
-> API metadata/upload-intent helper
-> objectKey/policy metadata
-> signedUrl.status = provider_not_configured
-> signedUrl.url = undefined
-> metadata persisted or held in memory depending on domain
-> no bytes written
-> no real retrieval URL
```

Status: implemented in multiple surfaces.

This is safer than pretending uploads work, but it is not production upload readiness.

## Asset Matrix

| Asset Type | Ready? | Current Status | Evidence |
| --- | --- | --- | --- |
| Avatar | No | User profile accepts `avatarUrl` string only. No avatar upload intent, binary upload, image picker, object write, or persisted object validation found. | `apps/api/src/modules/users/user.service.ts`, `apps/mobile/lib/features/profile/profile_screen.dart` |
| Image | No | Storage policy allows `image/jpeg` and `image/png`, but only as policy metadata. No real signed URL or byte upload path. | `apps/api/src/modules/storage/storage.service.ts` |
| Video | No | Storage policy allows video MIME types and media transcoding queue contracts exist, but processors are placeholders and write no objects. NestReel has no upload path. | `apps/api/src/modules/media/media.service.ts`, `apps/api/src/modules/media/workers/transcoding.worker.ts`, `apps/api/src/modules/redis/queue-processors.ts` |
| Audio | No | Room audio is live interaction/token related, not uploaded object storage. No audio upload asset pipeline found. | `apps/api/src/modules/rooms/controllers/rooms.controller.ts`, `apps/api/src/modules/rooms/room.service.ts` |
| Attachment | Partial metadata only | Credential/dispute/clinical attachments can create metadata and object keys, but the object write and retrieval path is absent. | `apps/api/src/modules/verification/verification.service.ts`, `apps/api/src/modules/consultations/consultation.service.ts`, `apps/api/src/modules/protected-transactions/protected-transactions.service.ts` |

## Flow Findings

### Profile Pictures

Ready: No.

Trace:

```text
Flutter profile UI
-> no picker/upload path
-> API PATCH /users/:id accepts avatarUrl
-> in-memory profile update
-> no object storage verification
```

Findings:

- `UserService.updateProfile()` only stores a caller-provided `avatarUrl`.
- There is no avatar-specific upload-intent route.
- The Flutter profile screen is a static CircleAvatar/initials shell.
- Production risk: callers could store arbitrary URL strings without a LifeNest-owned object lifecycle.

### NestReel Videos and Creator Media

Ready: No.

Trace:

```text
Flutter creator studio
-> POST /moderation/creator-upload-submissions
-> metadata-only moderation intake
-> mediaAccepted: false
-> mediaUploadState: deferred_until_review or not_requested
```

Findings:

- Creator upload moderation explicitly rejects `file`, `files`, `media`, `mediaUrl`, `mediaUrls`, `objectKey`, `sha256`, `mimeType`, `durationSeconds`, `buffer`, and `base64`.
- Flutter creator studio tests and models represent this as metadata-only with deferred media.
- `NestReel` has an optional persisted `mediaUrl`, but no API controller creates reels or uploads video files into storage.
- Seed reels do not include actual media URLs.
- Media transcoding is placeholder-only and returns no output manifest.

### Room Media and Recordings

Ready: Partial for live token, no for uploaded/stored recordings.

Trace:

```text
Flutter/live room
-> room media token endpoint
-> LiveKit token if configured
-> room recording start
-> sourceUrl supplied by caller or local:// fallback
-> replay metadata record
-> no object storage write
```

Findings:

- Room media token generation can sign LiveKit tokens when `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL` exist.
- That is real-time media access, not upload storage.
- `RoomService.startRecording()` defaults missing `sourceUrl` to `local://rooms/...`.
- `stopRecording()` creates replay lineage from that `sourceUrl`.
- No recorder, object-store write, or retrieval URL exists.

### Consultation Attachments

Ready: Partial metadata only.

Trace:

```text
Client supplies objectKey and metadata
-> POST /consultations/:id/attachments
-> durable clinical attachment metadata
-> access grants persisted
-> no StorageService upload intent
-> no real signed download URL
```

Findings:

- `ConsultationService.attachClinicalAttachment()` requires a durable `objectKey`.
- It persists rich governance metadata, moderation status, malware status, legal hold, retention, access grants, and lineage.
- It does not create or verify the object.
- `issueClinicalAttachmentAccessGrant()` records `objectKey` and expiry metadata but does not call storage signing.
- This is a strong metadata/governance foundation, but not file upload/retrieval readiness.

### Chat Attachments

Ready: No.

Trace:

```text
Flutter chat
-> text-only/static chat shell
-> websocket chat message echo/thread message
-> no attachment fields
-> no object storage
```

Findings:

- `ChatScreen` is text-only.
- `ChatGateway` echoes message body and has no attachment handling.
- `RoomsGateway` thread messages carry text body through `RoomService`; no attachment upload path was found.

### Credential Uploads

Ready: Partial metadata only.

Trace:

```text
Flutter provider marketplace repository
-> POST /verification/credentials/upload-intents
-> StorageService.createUploadIntent()
-> CredentialDocument metadata persisted
-> upload.signedUrl.url is undefined
```

Findings:

- This is the clearest upload-intent path.
- It generates `objectKey`, `sha256`, MIME, scan/moderation states, and document metadata.
- It still returns the stub storage signed URL intent, not a usable URL.
- The mobile repository parses the intent but does not upload bytes.

### Health Vault Reports

Ready: Metadata only by design.

Trace:

```text
Flutter Health Vault report metadata
-> POST /health-vault/reports
-> metadata saved in process memory
-> fileBodiesStored: false
-> contentStored: false
```

Findings:

- Health Vault policy explicitly says `persistence: in_memory_until_restart` and `fileBodiesStored: false`.
- Report metadata rejects raw report/value payloads.
- This is safe for current scope, but not upload readiness.

## Deployment Blockers

1. Real R2/S3 adapter is absent.
   - `StorageService` always uses `UnconfiguredObjectStorageProvider`.
   - Env credentials alone cannot make uploads work.

2. No usable signed upload URL exists.
   - Current signed URL intent returns `url: undefined`.

3. No server upload endpoint exists.
   - No multipart/form-data route or byte-stream ingestion was found.

4. No Flutter byte-upload workflow exists.
   - No file/image picker dependency.
   - No object upload repository.
   - No checksum generation over real file bytes.

5. No object verification exists.
   - No HEAD/stat call to R2/S3.
   - No checksum, content type, size, duration, or malware verification after upload.

6. No retrieval path exists.
   - Consultation access grants record policy metadata but do not generate a real signed download URL.
   - Public media URLs are not created after moderation approval.

7. Media/transcoding workers are placeholders.
   - Replay/media processors validate payloads only and explicitly do not read or write media.

8. Current Render storage env is incomplete for real usage.
   - `render.yaml` includes storage policy keys but not object storage endpoint/access credentials.
   - Even if credentials are added, a real adapter is still required.

## Production Readiness Assessment

| Domain | Readiness | Grade |
| --- | --- | --- |
| Storage provider integration | Stub only | Fail |
| Signed upload URLs | Stub only, no URL | Fail |
| Signed download/retrieval URLs | Not implemented | Fail |
| Flutter upload UX/transport | Not implemented | Fail |
| Credential upload metadata | Metadata persists, bytes absent | Partial |
| Consultation attachment governance | Strong metadata and lineage, bytes absent | Partial |
| NestReel media upload | Intentionally blocked/deferred | Fail for uploads, pass for fail-closed safety |
| Room recordings | Local/sourceUrl metadata only | Fail |
| Chat attachments | Not implemented | Fail |
| Health Vault report upload | Metadata-only by policy | Not an upload feature |

Final assessment: LifeNest is not production-ready for uploads or stored media. It is production-safer than a false-positive upload system because most sensitive paths fail closed or remain metadata-only, but the platform cannot currently satisfy the real storage path:

```text
Flutter -> API -> R2/S3 -> persisted URL -> retrieval
```

The safest deployment posture is to keep upload/media features labeled disabled, metadata-only, or review-deferred until a real storage adapter, signed URL lifecycle, mobile upload transport, object verification, scan/moderation completion, and retrieval path are implemented and tested.
