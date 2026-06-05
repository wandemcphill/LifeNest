# LifeNest Media Storage Hardening

Date: 2026-06-04
Status: Provider-backed upload URL and metadata baseline

## Upload Policy

The API exposes an upload policy through `StorageService.uploadPolicy()`:

- Providers: `local`, `r2`, and `s3`
- Allowed MIME types: `video/mp4`, `video/quicktime`, `image/jpeg`, `image/png`, `application/pdf`
- Default max bytes: `MEDIA_MAX_UPLOAD_BYTES`
- Default max duration: `MEDIA_MAX_DURATION_SECONDS`
- Object key prefix: `OBJECT_STORAGE_PRIVATE_PREFIX`
- Signed URL TTL: `OBJECT_STORAGE_SIGNED_URL_TTL_SECONDS`
- Scan state: required
- Moderation state: required
- Private and public buckets are separate.

## Provider Implementation

`StorageService.providerInterface()` exposes a real `StorageProvider` adapter. `LocalStorageProvider`, `R2StorageProvider`, and `S3StorageProvider` return signed upload/download URLs and report `writesObjects: true`. R2 and S3 use AWS SigV4 presigned URLs; local development uses HMAC-signed local object URLs.

## Required Object Metadata

Every media upload must carry:

- `ownerId`
- `sha256`
- `mimeType`
- `sizeBytes`
- `durationSeconds` for audio/video
- `sourceSurface`
- `district`
- `visibility`
- `scanStatus`
- `moderationStatus`

## Replay And Transcoding Contract

Replay uploads must enter `media-transcoding` with:

- `queueName`
- `idempotencyKey`
- `sha256`
- `mimeType`
- `durationSeconds`
- `scanStatus`
- `moderationStatus`
- `outputManifest`

Allowed terminal media states are `ready` and `failed`. A replay must not become public until scan, moderation, entitlement, and manifest creation have completed.

The `media-transcoding` placeholder result carries the same idempotency, metrics surface, and `{queue}.dead` dead-letter descriptor as the shared BullMQ worker runtime. It does not create an `outputManifest` or mutate media readiness.

## Remaining Release-Blocking Gaps

- No virus/abuse scan worker is wired.
- No transcoding output manifest is persisted.
- No bucket policy, lifecycle policy, or retention policy is represented in Terraform yet.
