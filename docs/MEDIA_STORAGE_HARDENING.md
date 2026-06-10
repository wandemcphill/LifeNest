# LifeNest Media Storage Hardening

Date: 2026-06-07
Status: Stage 5 deterministic local media pipeline with playback denial gates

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

`StorageService.providerInterface()` exposes a real `StorageProvider` adapter. `LocalStorageProvider`, `R2StorageProvider`, and `S3StorageProvider` return signed upload/download URLs and report `writesObjects: true`. R2 and S3 use AWS SigV4 presigned URLs for client upload/download plus server-side SigV4 object PUT/GET/DELETE for worker media execution; local development uses HMAC-signed local object URLs.

`StorageAsset` metadata is represented in Prisma and in the `StorageAssetRecord` source type. Uploads move through `requestUploadUrl`, `completeUpload`, and `getDownloadUrl` source surfaces before any higher-level media publication rule can attach the asset to a public experience.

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

`MediaService.transcodingPolicy()` reports `processorMode: 'deterministic-local-media-pipeline'` and marks scan execution, deterministic codec execution, rendition object writes, manifest persistence, playback policy, and promotion gates as wired. `TranscodingWorker.process()` and the standalone queue processor validate `MediaTranscodingPayload`, execute the scan step, write deterministic local renditions, persist a local media pipeline manifest, and leave assets unplayable unless moderation is approved or not required.

This is source/runtime readiness for local dev and focused tests. Delete/quarantine enforcement now targets the source object plus any persisted manifest and rendition objects. Production still needs real codec-provider validation, CDN token/cache revocation integration, and live R2/S3 credential/bucket certification for the server-side SigV4 object execution path.

## Stage 4 Enforcement

`StorageService.getDownloadUrl()` now denies signed download/playback URLs when:

- the storage asset metadata record does not exist;
- a private asset request has no owner auth or has an owner mismatch;
- the asset is still `upload_url_issued`;
- the asset is `quarantined` or `deleted`;
- scan state is `failed` or `quarantined`;
- moderation state is `rejected` or `quarantined`;
- a public asset is not `ready` with passed/clean/not-required scan and approved/not-required moderation.

This closes the source-level access gap for unknown, unready, quarantined, and deleted objects. Local-provider enforcement physically deletes the source, manifest, and rendition objects, and R2/S3 providers now execute signed server-side object deletion when configured. Failed provider deletes still fall back to durable tombstones plus API denial, and CDN cache/token revocation remains separate.

## Media Readiness Truth Table

| Capability | Current state | Launch impact |
| --- | --- | --- |
| Upload URL creation | Real provider-backed signed intents | Available for upload intake |
| Local object writes | Real for local provider | Dev/test only |
| R2/S3 object writes | Server-side SigV4 PUT/GET/DELETE wired for worker media objects, plus signed client upload/download intents | Needs live provider credential and bucket-policy certification |
| Durable upload metadata | `StorageAsset` metadata record | Available |
| Download/playback denial | Enforced for unknown, unready public, quarantined, deleted, rejected, failed scan states | Available as a source safety gate |
| Malware/abuse scan execution | Wired deterministic local scan with clean/quarantine outcomes | Available for dev/test |
| Moderation-to-media readiness bridge | Playback requires approved/not-required moderation, but moderation provider remains external | Partial |
| Codec transcode execution | Wired deterministic local rendition generation | Available for dev/test |
| Rendition object writes | Wired through provider direct writes for local and S3-compatible providers | Needs live R2/S3 certification |
| Thumbnail extraction | Not production-certified | Needs production codec/provider validation |
| Manifest persistence | Wired as JSON object plus `StorageAsset.metadata.manifest` | Available in source; needs live R2/S3 certification |
| CDN playback token/cache policy | API playback URL policy denies private/unready/bad-state assets | Needs CDN revocation integration |
| Quarantine/delete provider object removal | Local provider physically deletes objects; R2/S3 providers execute signed server-side deletes and tombstone on failure | Needs live provider/CDN certification |

## Release-Blocking Gaps

- Production codec-provider validation is not certified.
- CDN token/cache revocation is not integrated.
- No bucket policy, lifecycle policy, or retention policy is represented in Terraform yet.
- R2/S3 server-side object execution is wired in source but still needs live credential, bucket policy, and provider-object verification drills.
- Live object-storage credentials, CDN behavior, provider object verification, and staging media publication drills remain separate from the source gate.
