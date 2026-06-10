# NestReel Media Upload Readiness

Date: 2026-06-07
Thread: Stage 5 Worker D - Real media pipeline implementation
Status: deterministic local media pipeline with playback denial gates

## Scope Boundary

This report tracks the current source contract for NestReel-adjacent media upload readiness. It does not certify a full production media launch, live object-storage credentials, CDN policy, mobile upload UX, or broad end-to-end runtime execution. Full builds and broad tests remain coordinated by the main thread.

Stage 3 Worker D touched only the source gate and stale documentation surfaces:

- `scripts/check-stage3-launch-readiness.mjs`
- `package.json`
- `docs/nestreel/media-upload-readiness.md`
- `docs/MEDIA_STORAGE_HARDENING.md`

## Current Source State

### Storage Provider Baseline

`StorageService` now exposes provider-backed upload/download intent surfaces rather than a purely unconfigured policy shell.

Current source evidence:

- `StorageAsset` exists in `apps/api/src/database/prisma/schema.prisma`.
- `StorageService.requestUploadUrl()` creates a metadata record and signed upload intent.
- `StorageService.completeUpload()` verifies owner binding and marks an issued asset as uploaded.
- `StorageService.getDownloadUrl()` issues a signed download intent for an existing asset.
- `LocalStorageProvider` supports HMAC-signed local upload/download URLs and direct local object writes.
- `R2StorageProvider` and `S3StorageProvider` produce SigV4 signed URLs when configured and expose server-side SigV4 object PUT/GET/DELETE for worker media execution.
- Providers report `writesObjects: true` through `providerInterface()`.

The source supports these asset types:

- `avatar`
- `consultation_attachment`
- `credential_document`
- `chat_attachment`
- `nestreel_video`
- `nestreel_thumbnail`
- `room_recording`

The storage policy still requires checksum, MIME, scan, moderation, visibility, and owner metadata. That policy is necessary but not sufficient for public NestReel publishing.

### Upload Lifecycle

There is now a generic `StorageAsset` metadata lifecycle:

| State | Current source status |
| --- | --- |
| `upload_url_issued` | Created by `requestUploadUrl()` with owner, bucket, object key, provider, checksum, MIME type, scan state, and moderation state. |
| `uploaded` | Set by `completeUpload()` after owner validation and local-object existence validation when the local provider is active. |
| `ready` | Promoted by the scan/transcode/manifest path once scan passes and moderation is approved or not required. |

Current public NestReel media gates:

- Deterministic local scan execution moves assets through `scan_pending`, `scan_clean`, `scan_failed`, and `quarantined`.
- Transcode execution writes deterministic local renditions and persists a JSON manifest before playback is allowed.
- Playback URL policy denies private, incomplete, quarantined, deleted, failed-scan, rejected-moderation, and manifest-unready assets.
- Delete/quarantine physically deletes local source, manifest, and rendition objects; R2/S3 providers execute signed server-side deletes when configured and fall back to durable tombstones plus API denial if provider execution fails.
- Feed exposure now suppresses `mediaUrl` unless the durable NestReel row carries asset id, manifest object key, `ready` pipeline state, clean/passed scan, approved/not-required moderation, manifest readiness, object-write proof, and publication timestamp. The source now includes a guarded creator publication transaction and `POST /nestreel/reels/:id/media/publish`; live CDN revocation, provider certification, and broader creator UX still need production validation.

### Transcoding

The media queue source has moved past the old stale queue wording. Current source behavior:

- `MediaService.processReplayUpload()` returns `resultType: 'queued'` with `status: 'queued'`, queue metadata, payload validation, idempotency, metrics, and DLQ descriptors.
- `MediaService.transcodingPolicy()` reports `processorMode: 'deterministic-local-media-pipeline'`, `scanRequired: true`, `moderationRequired: true`, and output qualities `240p`, `480p`, and `720p`.
- `TranscodingWorker.process()` validates `MediaTranscodingPayload`, executes scan, writes deterministic local renditions, and persists a local media pipeline manifest.
- `createMediaTranscodingProcessor()` uses the same storage execution path and returns completed execution metadata with `manifestPersisted: true`, `objectsWritten: true`, `scanStatus: 'clean'` on clean input, and `pipelineStatus: 'manifest_ready'` until moderation can promote to `ready`.

The deterministic local manifest proves dev/test object writes and manifest persistence. Mocked provider tests cover R2/S3 SigV4 PUT/GET/DELETE request construction, but this does not certify production codec fidelity, thumbnail extraction, CDN cache revocation, or live R2/S3 credentials and bucket policy.

### Stage 4 Enforcement

`StorageService.getDownloadUrl()` now blocks signed download/playback URLs unless a durable `StorageAsset` record exists and its state permits access. Source enforcement now denies:

- unknown bucket/object downloads with no asset metadata;
- private asset requests without owner auth or with owner mismatch;
- `upload_url_issued` assets;
- `quarantined` or `deleted` assets;
- failed/quarantined scan states;
- rejected/quarantined moderation states;
- public assets that are not `ready` with passed/clean/not-required scan and approved/not-required moderation.

This is an API access-denial gate with provider deletion where configured. It is not yet real CDN revocation, and failed non-local provider deletion is still represented as a durable tombstone.

## Media Readiness Truth Table

| Path | Real now? | Current source behavior | Launch status |
| --- | --- | --- | --- |
| Upload URL creation | Yes | Provider-backed signed upload intents | Usable intake baseline |
| Local object write/read | Yes | HMAC local provider writes/reads bytes | Dev/test only |
| R2/S3 object write | Yes in source | Server-side SigV4 write/read/delete methods plus signed client intents | Needs live credential and bucket-policy validation |
| Storage metadata | Yes | `StorageAsset` records issued/uploaded states | Usable baseline |
| Unknown object playback denial | Yes | No synthetic asset metadata for bucket/object miss | Enforced |
| Quarantine/delete playback denial | Yes | Download URL blocks quarantined/deleted/rejected/failed states | Enforced in API source |
| Public ready playback gate | Yes | Public URL requires `ready` plus clean scan and approved moderation | Enforced in API source |
| Malware/abuse scan execution | Partial | Deterministic local scan with clean/quarantine outcomes | Needs production scanner/provider |
| Moderation readiness bridge | Partial | Playback and NestReel `mediaUrl` exposure require approved/not-required moderation | Source publication transaction exists; live CDN/provider certification still needed |
| Codec transcode execution | Partial | Deterministic local rendition generation | Needs production codec validation |
| Rendition object writes | Yes in source | Local and S3-compatible providers write rendition objects | Needs R2/S3 runtime certification |
| Manifest persistence | Yes in source | JSON manifest object and `StorageAsset.metadata.manifest` | Needs production storage certification |
| CDN/playback token policy | Partial | API playback URL denies non-ready assets | Needs CDN revocation integration |
| Provider object quarantine/delete | Partial | Local physical delete and S3-compatible signed delete are wired; failed provider execution tombstones | Needs live R2/S3/CDN certification |

### NestReel Runtime Boundary

NestReel runtime can expose an optional `mediaUrl`, feed/ranking fields, and public moderation summaries. `mediaUrl` is now hidden unless durable media publication fields prove the asset is ready. NestReel still does not own a dedicated `ReelsMediaAsset` model, public playback manifest lifecycle, scan audit, or CDN URL lifecycle, but it now does own a guarded source-level media publication transaction.

Future media attachment must preserve the existing public safety gates:

- Do not publish a reel from upload intent alone.
- Do not publish a reel from scan success alone.
- Do not publish a reel from moderation approval alone.
- Do not publish a reel from transcoding success alone.
- Do not expose object keys, raw provider errors, scan internals, moderation case ids, or reviewer metadata through public NestReel responses.

## Notification And Moderation Processor Boundary

Stage 3 does not wire notification or moderation providers. The standalone queue processors for `push-notifications` and `moderation-events` may remain validation-only only when the source explicitly bounds them:

- The processor entry must call the shared bounded helper.
- Payloads must be validated before any result is returned.
- The result type must remain `validated_placeholder`.
- The note must say the delivery/model provider is not wired yet.
- The processor entry must not claim real delivery, reviewed, or escalated outcomes through local stubs.

The Stage 3 gate enforces this boundary so production-looking local stubs cannot silently become the BullMQ delivery path.

## Remaining Production Certification Gaps

The following remain outside the Stage 5 source gate for real NestReel media:

1. Dedicated `ReelsMediaAsset` ownership model or confirmed use of `StorageAsset` as the canonical media asset.
2. Live certification of the creator publication transaction, including CDN revocation behavior, provider write/delete verification, and end-to-end creator UX.
3. Production malware/abuse scanner certification beyond the deterministic local clean/quarantine path.
4. Moderation bridge tying review outcomes to media asset readiness.
5. Production transcode provider validation and thumbnail extraction.
6. CDN playback token/cache revocation integration.
7. Live provider deletion/quarantine certification for R2/S3 plus feed visibility revocation.
8. Mobile creator upload UI, retry, progress, and signed URL refresh behavior.
9. Operational runbooks and alerts for scan/transcode/provider backlog.

## Source Gate

Run the Stage 3 source-only gate with:

```bash
npm run check:stage3:source
```

The gate verifies:

- No stale queued-placeholder token remains in source/docs.
- Media readiness docs describe the current provider-backed and deterministic local media pipeline contract.
- `push-notifications` and `moderation-events` processors are either real non-placeholder processors or explicitly bounded validation-only processors.

This gate is intentionally source-only. It does not run full builds, broad tests, Docker, Flutter, Prisma generation, Redis, or provider integrations.

Stage 4 focused checks used for this source update:

```bash
npm exec -- tsc --pretty false --target ES2022 --module CommonJS --moduleResolution Node --experimentalDecorators true --emitDecoratorMetadata true --esModuleInterop true --skipLibCheck true --types node --rootDir apps/api --outDir .tmp/stage5-media-test apps/api/test/storage.provider.spec.ts apps/api/test/queue-domain-jobs.spec.ts
node --test .tmp/stage5-media-test/test/storage.provider.spec.js .tmp/stage5-media-test/test/queue-domain-jobs.spec.js
```
