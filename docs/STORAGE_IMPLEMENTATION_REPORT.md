# LifeNest Production Storage Implementation Report

Date: 2026-06-04

Status: Implemented provider-backed storage URL flow.

## Summary

The previous stub-only storage state has been eliminated from the active storage implementation. `StorageService.providerInterface()` now reports a real provider adapter with `writesObjects: true` for supported providers instead of `provider_not_configured`, `stub_only`, `url: undefined`, and `writesObjects: false`.

Provider selection is driven by:

```text
STORAGE_PROVIDER=local | r2 | s3
```

For backward compatibility, `OBJECT_STORAGE_PROVIDER=cloudflare_r2`, `OBJECT_STORAGE_PROVIDER=r2`, and `OBJECT_STORAGE_PROVIDER=s3_compatible` are normalized when `STORAGE_PROVIDER` is absent.

## Files Changed

| File | Purpose |
| --- | --- |
| `apps/api/src/modules/storage/storage.providers.ts` | Adds `StorageProvider`, `R2StorageProvider`, `S3StorageProvider`, and `LocalStorageProvider`. |
| `apps/api/src/modules/storage/storage.service.ts` | Replaces stub storage with provider-backed upload/download URL generation, upload completion, local object IO, and metadata persistence. |
| `apps/api/src/modules/storage/storage.controller.ts` | Adds `POST /storage/upload-url`, `POST /storage/complete`, `GET /storage/download-url`, plus signed local object transfer endpoints. |
| `apps/api/src/modules/storage/storage.module.ts` | Registers storage controller/service as an API module. |
| `apps/api/src/app.module.ts` | Wires `StorageModule` into the application. |
| `apps/api/src/database/prisma/schema.prisma` | Adds `StorageAsset` metadata model. |
| `apps/api/src/database/prisma/migrations/20260604110000_storage_assets/migration.sql` | Adds durable `StorageAsset` table and indexes. |
| `apps/api/test/storage.provider.spec.ts` | Adds direct test coverage for all required asset types using local direct upload. |
| `packages/contracts/src/routes.ts` | Adds shared storage endpoint route constants. |
| `apps/mobile/lib/core/network/lifenest_api_contracts.dart` | Adds mobile route constants for the storage endpoints. |
| `.env.example` | Adds local storage provider defaults. |
| `.env.render.example` | Adds R2 provider selection and credential placeholders. |
| `docs/MEDIA_STORAGE_HARDENING.md` | Updates hardening docs from stub-only to provider-backed baseline. |
| `docs/PRODUCTION_HARDENING.md` | Updates production hardening storage row. |
| `scripts/check-production-hardening.mjs` | Updates storage hardening gate to verify real provider architecture. |

## Provider Architecture

```text
StorageProvider
|-- R2StorageProvider
|   `-- AWS SigV4 presigned PUT/GET URLs against Cloudflare R2 endpoint
|-- S3StorageProvider
|   `-- AWS SigV4 presigned PUT/GET URLs against S3 or S3-compatible endpoint
`-- LocalStorageProvider
    `-- HMAC-signed local PUT/GET object URLs for development/certification
```

R2 and S3 use Node `crypto` SigV4 signing and do not require a new SDK dependency. Local storage writes objects under `STORAGE_LOCAL_ROOT` and returns signed local URLs under `STORAGE_LOCAL_BASE_URL`.

## Upload Flow

```text
Client
  -> POST /storage/upload-url
  <- signed provider PUT URL + required headers + provisional asset metadata
  -> upload bytes directly to provider URL
  -> POST /storage/complete
  <- persisted StorageAsset metadata
  -> GET /storage/download-url
  <- signed provider GET URL
```

Metadata is persisted in `StorageAsset` on completion with:

- asset type
- owner
- provider
- bucket/object key
- visibility
- SHA-256
- MIME type
- size/filename
- scan status
- moderation status
- completion timestamp

## Endpoints

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/storage/upload-url` | `POST` | Validates asset type/MIME/size and returns a signed provider upload URL. |
| `/storage/complete` | `POST` | Finalizes upload metadata and upserts a durable `StorageAsset`. |
| `/storage/download-url` | `GET` | Returns a signed provider download URL for an existing asset. |
| `/storage/local/upload/:token` | `PUT` | Local provider signed byte upload target. |
| `/storage/local/download/:token` | `GET` | Local provider signed byte download target. |

## Asset Coverage

| Asset Type | Status | Notes |
| --- | --- | --- |
| `avatar` | Supported | Image JPEG/PNG, public by default. |
| `consultation_attachment` | Supported | PDF/JPEG/PNG, private by default. |
| `credential_document` | Supported | PDF/JPEG/PNG, private by default. |
| `chat_attachment` | Supported | PDF/JPEG/PNG/MP4, private by default. |
| `nestreel_video` | Supported | MP4/QuickTime, private by default pending scan/moderation. |
| `nestreel_thumbnail` | Supported | JPEG/PNG, private by default pending moderation. |
| `room_recording` | Supported | MP4/QuickTime, private by default. |

Unsupported requested assets remaining: none.

## Remaining Gaps

- Virus/abuse scanning is still represented by metadata state; a real scan worker is not wired.
- Media transcoding workers still need real object reads/writes and output manifest persistence.
- CDN/egress URL policy is not implemented beyond signed provider download URLs.
- Terraform/bucket lifecycle, retention, and quarantine policies are not represented.
- S3/R2 upload completion does not perform a provider `HEAD` check; it trusts the client completion call and persists metadata. Local provider verifies object presence.

## Verification

Commands run:

```powershell
npm run prisma:generate
npm --workspace apps/api run typecheck
npm run check:api:direct
npm run check:hardening
```

Results:

- Prisma Client generation passed.
- API typecheck passed.
- API direct tests passed: 198 passing, 0 failing.
- New storage provider test passed across all required asset types.
- Production hardening check passed with the updated provider-backed storage gate.
