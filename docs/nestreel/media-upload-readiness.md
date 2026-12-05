# NestReel Media Upload Readiness

Date: 2026-06-01  
Thread: F - Reels Media Upload Readiness Without Runtime Wiring  
Status: blueprint and isolated candidate artifacts only

## Scope Boundary

This report prepares LifeNest for real reels media infrastructure without wiring runtime code. Thread F did not edit NestReel runtime services, controllers, rankers, Prisma schema, migrations, Flutter feed runtime, storage modules, media modules, or payment/escrow systems.

Writable outputs created by this thread:

- `docs/nestreel/media-upload-readiness.md`
- `artifacts/nestreel/media-upload/gap-map.json`
- `artifacts/nestreel/media-upload/candidate-types.ts`

## Read-Only Inspection

Thread F inspected these existing surfaces:

- `apps/api/src/modules/storage/storage.service.ts`
- `apps/api/src/modules/media/media.service.ts`
- `apps/api/src/modules/media/workers/transcoding.worker.ts`
- `apps/api/src/modules/transcoding/transcoding.service.ts`
- `apps/api/src/modules/redis/queue-contracts.ts`
- `apps/api/src/modules/moderation/moderation.service.ts`
- `apps/api/src/modules/nestreel/nestreel.service.ts`
- `apps/api/src/database/prisma/schema.prisma`
- `.env.example`
- `docs/MEDIA_STORAGE_HARDENING.md`
- `infrastructure/bullmq/topology.yml`
- `infrastructure/bullmq/README.md`
- mobile creator-upload moderation models and repository

## What Exists

### Storage Policy

`StorageService` exposes a media upload policy with:

- provider labels: `cloudflare_r2` and `s3_compatible`
- allowed MIME types: MP4, QuickTime, JPEG, PNG, PDF
- max bytes and duration from media environment variables
- private and public bucket names
- object key prefix
- signed URL TTL policy
- required checksum header policy
- scan and moderation requirement flags

This is policy and adapter shape only. The active provider adapter is `UnconfiguredObjectStorageProvider`.

### R2/S3 Integration

R2/S3 integration does not currently exist as a runtime object writer.

Evidence:

- `.env.example` declares object storage variables.
- `StorageService` can describe a future provider interface.
- `StorageService.createSignedUrlIntent()` returns `provider_not_configured`, `url: undefined`, and `writesObjects: false`.
- No Cloudflare R2, AWS S3, or generic S3-compatible SDK client is wired for object put, head, get, delete, multipart upload, lifecycle tagging, or URL signing.

### Upload Lifecycle

There is no durable NestReel media upload lifecycle today.

Required states for future reels media:

| State | Current status |
| --- | --- |
| `pending` | Partially represented in placeholder policy and queue payloads. Not persisted as reels media state. |
| `scanned` | Not represented for reels. |
| `approved` | NestReel has content moderation status, but not a media asset approval state. |
| `quarantined` | Exists in clinical attachment governance concepts, not in reels media. |
| `deleted` | Not represented for reels media assets. |

Creator upload moderation is currently metadata-only. The backend rejects real media fields such as `mediaUrl`, `objectKey`, `sha256`, `mimeType`, `durationSeconds`, `buffer`, and `base64`. Mobile models represent media upload as `not_requested` or `deferred_until_review`. This is the correct fail-closed behavior until real storage and scan wiring exist.

### Transcoding

Transcoding exists only as a placeholder contract.

What exists:

- `MediaTranscodingPayload` in queue contracts.
- `media-transcoding` queue topology and worker surface.
- `MediaService.processReplayUpload()` returning `queued_placeholder`.
- `TranscodingWorker.process()` validating payloads and returning `validated_placeholder`.
- `MediaService.transcodingPolicy()` reserving output qualities `240p`, `480p`, and `720p`.

What does not exist:

- media file reads
- transcoder invocation
- output object writes
- thumbnail generation
- playback manifest persistence
- ready/failed state mutation on a durable media record

### CDN And Signed URLs

Signed URL policy exists. Signed URLs do not.

Current behavior:

- Upload/download URL operations are named.
- TTL and max TTL are named.
- Required checksum headers are named.
- Private/public bucket behavior is named.
- The provider returns no usable URL because it is intentionally unconfigured.

Missing behavior:

- upload URL endpoint
- playback URL endpoint
- manifest URL signing
- thumbnail URL signing
- CDN host or token policy
- URL revocation/revalidation
- public playback promotion after moderation

### NestReel Runtime Shape

NestReel runtime currently stores and returns an optional `mediaUrl` plus feed/ranking/moderation fields. It does not own a durable media asset table, object key, checksum, scan result, transcoding manifest, CDN URL, or media lifecycle event log.

The NestReel ranker and moderation summary correctly gate public feed visibility based on moderation, misinformation risk, health-claim review, creator verification, educational value, and duration. Future media upload wiring must not bypass those gates.

## Gap Map Summary

The detailed machine-readable gap map is in:

- `artifacts/nestreel/media-upload/gap-map.json`

Highest-priority gaps:

1. Durable `ReelsMediaAsset` model and lifecycle events.
2. Real object storage provider adapter.
3. Authenticated signed upload intent route.
4. Checksum, MIME, size, and duration verification after upload.
5. Malware/abuse scanning worker.
6. Media moderation bridge from review outcome to media lifecycle state.
7. Real transcoding worker and manifest persistence.
8. CDN/signed playback URL policy.
9. Deletion/quarantine enforcement across object storage, feed visibility, and URLs.

## LifeNest-Safe Blueprint

Recommended future flow:

1. Creator submits metadata only through the current moderation surface.
2. Moderation returns `defer_media_upload` until metadata passes the required human, medical, or safety review.
3. After Thread A defines backend ownership, a new post-review upload intent route creates a private upload intent.
4. The upload intent returns a provider-backed signed upload URL only when object storage is configured.
5. The client uploads directly to private object storage with required checksum headers.
6. Backend or worker verifies object existence, checksum, MIME, size, duration, and owner binding.
7. Scan worker updates media from `pending` to `scanned` or `quarantined`.
8. Moderation bridge updates media to `approved` only when scan is clean and content review clears.
9. Transcoding worker reads approved private input, writes private variants and thumbnails, and persists a manifest.
10. NestReel can attach only an approved, clean, ready media asset to a public feed item.
11. Playback uses short-lived signed URLs or CDN tokens and revalidates media state.
12. Quarantine or deletion immediately blocks playback URL issuance and detaches feed visibility.

Fail-closed rules:

- Upload intent alone must not publish a reel.
- Scan success alone must not publish a reel.
- Moderation approval alone must not publish a reel without clean scan and ready manifest.
- Transcoding success alone must not publish a reel without clean scan and moderation approval.
- Public URLs must not expose object keys, raw provider errors, scan details, or moderation case ids.

## Candidate Types

Candidate TypeScript interfaces are in:

- `artifacts/nestreel/media-upload/candidate-types.ts`

They are intentionally isolated and not imported by runtime code. They describe:

- `ReelsMediaLifecycleState`
- `ReelsMediaUploadIntentCandidate`
- `ReelsMediaAssetCandidate`
- `ReelsMediaTranscodeManifestCandidate`
- `ReelsSignedUrlCandidate`
- lifecycle transition candidates
- a publication gate requiring approved lifecycle, clean scan, approved moderation, and ready transcoding

## What Can Be Wired After Thread A/B

Thread A should own backend contract and persistence decisions before any runtime wiring:

- durable reels media model
- upload intent API
- signed URL provider contract
- lifecycle transitions and role permissions
- media scan and moderation bridge
- media-to-NestReel attachment rules
- playback URL freshness and revalidation contract

Thread B should wait for Thread A contracts before mobile implementation:

- creator upload UI
- upload progress and retry state
- signed URL refresh
- playback URL refresh
- offline behavior
- media error surfaces

## Exact Future Files Requiring Ownership

Future implementation will need coordinated ownership of:

- `apps/api/src/modules/storage/storage.service.ts`
- `apps/api/src/modules/media/media.service.ts`
- `apps/api/src/modules/media/workers/transcoding.worker.ts`
- `apps/api/src/modules/redis/queue-contracts.ts`
- `apps/api/src/modules/moderation/moderation.service.ts`
- `apps/api/src/modules/moderation/moderation.controller.ts`
- `apps/api/src/modules/nestreel/nestreel.service.ts`
- `apps/api/src/modules/nestreel/nestreel.controller.ts`
- `apps/api/src/modules/nestreel/nestreel.module.ts`
- `apps/api/src/database/prisma/schema.prisma`
- `apps/api/src/database/prisma/migrations/*`
- `apps/mobile/lib/features/creator_studio/*`
- `apps/mobile/lib/features/feed/*`
- `.env.example`
- `infrastructure/bullmq/topology.yml`
- `infrastructure/docker/*`
- `docs/MEDIA_STORAGE_HARDENING.md`

Thread F intentionally did not edit those files.

## Handoff For Thread A

Thread A should decide:

1. Canonical `ReelsMediaAsset` persistence shape.
2. Whether metadata review must complete before upload intent creation. Thread F recommends yes.
3. Canonical lifecycle transitions for `pending`, `scanned`, `approved`, `quarantined`, and `deleted`.
4. Which roles can quarantine, delete, restore, or issue playback URLs.
5. Whether media scan and moderation outcomes are separate tables, lifecycle events, or fields on a media asset.
6. How signed URL freshness appears in API contracts without leaking object keys.
7. How NestReel feed items reference approved media without changing ranking or moderation gates.

## Validation Notes

This thread should be validated with:

- JSON parsing for `gap-map.json`.
- TypeScript syntax check for `candidate-types.ts`.
- Existing hardening guard, because it already checks media policy placeholders.
- NestReel static guard, because this work must not wire artifact files into runtime.

