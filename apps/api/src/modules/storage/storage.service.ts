import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { resolve } from 'path';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  LocalStorageProvider,
  ObjectStorageVisibility,
  R2StorageProvider,
  S3StorageProvider,
  SignedUrlOperation,
  type StorageObjectDeleteResult,
  StorageProvider,
  StorageProviderName,
} from './storage.providers';

export type StorageAssetType =
  | 'avatar'
  | 'consultation_attachment'
  | 'credential_document'
  | 'chat_attachment'
  | 'nestreel_video'
  | 'nestreel_thumbnail'
  | 'room_recording';

export type MediaPipelineStatus =
  | 'uploaded'
  | 'object_written'
  | 'scan_pending'
  | 'scan_clean'
  | 'scan_failed'
  | 'transcode_pending'
  | 'transcoded'
  | 'manifest_ready'
  | 'ready'
  | 'quarantined'
  | 'deleted';

export interface MediaUploadPolicy {
  provider: StorageProviderName;
  allowedMimeTypes: string[];
  maxBytes: number;
  maxDurationSeconds: number;
  objectKeyPrefix: string;
  signedUrlTtlSeconds: number;
  scanRequired: boolean;
  moderationRequired: boolean;
  privateBucket: string;
  publicBucket: string;
}

export interface ObjectStorageSignedUrlIntent {
  provider: StorageProviderName;
  operation: SignedUrlOperation;
  bucket: string;
  objectKey: string;
  visibility: ObjectStorageVisibility;
  expiresInSeconds: number;
  method: 'PUT' | 'GET';
  url: string;
  status: 'configured' | 'missing_configuration';
  requiredHeaders: Record<string, string>;
}

export interface SignedUrlPolicy {
  provider: StorageProviderName;
  endpoint?: string;
  region: string;
  privateBucket: string;
  publicBucket: string;
  defaultTtlSeconds: number;
  maxTtlSeconds: number;
  allowedOperations: SignedUrlOperation[];
  upload: {
    allowedMimeTypes: string[];
    requiredHeaders: string[];
    requireSha256Checksum: boolean;
  };
  download: {
    privateRequiresOwnerAuth: boolean;
    publicRequiresReadyModeration: boolean;
  };
  signing: {
    accessKeyEnv: string;
    secretKeyEnv: string;
    status: 'configured' | 'missing_credentials' | 'local';
  };
}

export interface StorageAssetRecord {
  id: string;
  assetType: StorageAssetType;
  ownerId: string;
  provider: StorageProviderName;
  bucket: string;
  objectKey: string;
  visibility: ObjectStorageVisibility;
  sha256: string;
  mimeType: string;
  sizeBytes?: number;
  filename?: string;
  status: 'upload_url_issued' | 'uploaded' | 'ready' | 'quarantined' | 'deleted';
  scanStatus: 'required' | 'not_required' | 'pending' | 'passed' | 'clean' | 'failed' | 'quarantined';
  moderationStatus: 'pending' | 'not_required' | 'approved' | 'rejected' | 'quarantined';
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface MediaScanResult {
  status: 'clean' | 'failed';
  scanner: string;
  scannedAt: string;
  reason?: string;
}

export interface MediaPipelineManifest {
  manifestKind: 'local_media_pipeline_manifest';
  sourceObjectKey: string;
  manifestObjectKey: string;
  sha256: string;
  visibility: ObjectStorageVisibility;
  persisted: boolean;
  objectsWritten: boolean;
  publicPlaybackAllowed: boolean;
  renditions: Array<{
    quality: '240p' | '480p' | '720p';
    objectKey: string;
    mimeType: string;
    sizeBytes: number;
    persisted: boolean;
    objectWritten: boolean;
  }>;
}

type StorageObjectDeleteEnforcement = StorageObjectDeleteResult & {
  objects: Array<StorageObjectDeleteResult & { error?: string }>;
};

const DEFAULT_ALLOWED_MIME_TYPES = [
  'video/mp4',
  'video/quicktime',
  'image/jpeg',
  'image/png',
  'application/pdf',
];

const ASSET_TYPE_POLICIES: Record<
  StorageAssetType,
  { mimeTypes: string[]; defaultVisibility: ObjectStorageVisibility }
> = {
  avatar: {
    mimeTypes: ['image/jpeg', 'image/png'],
    defaultVisibility: 'public',
  },
  consultation_attachment: {
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    defaultVisibility: 'private',
  },
  credential_document: {
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    defaultVisibility: 'private',
  },
  chat_attachment: {
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'video/mp4'],
    defaultVisibility: 'private',
  },
  nestreel_video: {
    mimeTypes: ['video/mp4', 'video/quicktime'],
    defaultVisibility: 'private',
  },
  nestreel_thumbnail: {
    mimeTypes: ['image/jpeg', 'image/png'],
    defaultVisibility: 'private',
  },
  room_recording: {
    mimeTypes: ['video/mp4', 'video/quicktime'],
    defaultVisibility: 'private',
  },
};

const MAX_SIGNED_URL_TTL_SECONDS = Number(
  process.env.OBJECT_STORAGE_MAX_SIGNED_URL_TTL_SECONDS ?? 3600,
);

@Injectable()
export class StorageService {
  private static readonly sharedMemoryAssets = new Map<string, StorageAssetRecord>();
  private readonly providerAdapter: StorageProvider;
  private readonly memoryAssets = StorageService.sharedMemoryAssets;

  constructor(@Optional() private readonly prisma?: PrismaService) {
    this.providerAdapter = createStorageProvider(this.selectedProvider());
  }

  providerInterface() {
    return this.providerAdapter.describe();
  }

  uploadPolicy(): MediaUploadPolicy {
    return {
      provider: this.selectedProvider(),
      allowedMimeTypes: this.allowedMimeTypes(),
      maxBytes: Number(process.env.MEDIA_MAX_UPLOAD_BYTES ?? 2_147_483_648),
      maxDurationSeconds: Number(process.env.MEDIA_MAX_DURATION_SECONDS ?? 7_200),
      objectKeyPrefix: process.env.OBJECT_STORAGE_PRIVATE_PREFIX ?? 'media/private',
      signedUrlTtlSeconds: Number(
        process.env.OBJECT_STORAGE_SIGNED_URL_TTL_SECONDS ?? 900,
      ),
      scanRequired: true,
      moderationRequired: true,
      privateBucket:
        process.env.OBJECT_STORAGE_PRIVATE_BUCKET ?? 'lifenest-private',
      publicBucket:
        process.env.OBJECT_STORAGE_PUBLIC_BUCKET ?? 'lifenest-public',
    };
  }

  signedUrlPolicy(): SignedUrlPolicy {
    const uploadPolicy = this.uploadPolicy();
    const provider = this.providerInterface();
    const credentialsConfigured = Boolean(
      process.env.OBJECT_STORAGE_ACCESS_KEY_ID &&
        process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY,
    );

    return {
      provider: uploadPolicy.provider,
      endpoint: provider.endpoint ?? process.env.OBJECT_STORAGE_ENDPOINT,
      region: process.env.OBJECT_STORAGE_REGION ?? defaultRegion(uploadPolicy.provider),
      privateBucket: uploadPolicy.privateBucket,
      publicBucket: uploadPolicy.publicBucket,
      defaultTtlSeconds: uploadPolicy.signedUrlTtlSeconds,
      maxTtlSeconds: MAX_SIGNED_URL_TTL_SECONDS,
      allowedOperations: ['upload', 'download'],
      upload: {
        allowedMimeTypes: [...uploadPolicy.allowedMimeTypes],
        requiredHeaders: ['content-type', 'x-amz-checksum-sha256'],
        requireSha256Checksum: true,
      },
      download: {
        privateRequiresOwnerAuth: true,
        publicRequiresReadyModeration: true,
      },
      signing: {
        accessKeyEnv: 'OBJECT_STORAGE_ACCESS_KEY_ID',
        secretKeyEnv: 'OBJECT_STORAGE_SECRET_ACCESS_KEY',
        status:
          uploadPolicy.provider === 'local'
            ? 'local'
            : credentialsConfigured
              ? 'configured'
              : 'missing_credentials',
      },
    };
  }

  createUploadIntent(input: {
    sha256: string;
    mimeType: string;
    ownerId: string;
    visibility?: ObjectStorageVisibility;
    assetType?: StorageAssetType;
    filename?: string;
    sizeBytes?: number;
  }) {
    const assetType = this.normalizeAssetType(input.assetType ?? 'credential_document');
    const policy = this.uploadPolicy();
    const assetPolicy = ASSET_TYPE_POLICIES[assetType];
    const visibility = input.visibility ?? assetPolicy.defaultVisibility;
    const objectKey = this.objectKeyFor({
      ownerId: input.ownerId,
      sha256: input.sha256,
      visibility,
      assetType,
      filename: input.filename,
      mimeType: input.mimeType,
    });
    const allowed = this.isMimeAllowed(assetType, input.mimeType);

    return {
      provider: policy.provider,
      bucket: this.bucketFor(visibility),
      objectKey,
      assetType,
      sha256: input.sha256,
      mimeType: input.mimeType,
      allowed,
      signedUrlTtlSeconds: policy.signedUrlTtlSeconds,
      signedUrl: allowed
        ? this.createSignedUrlIntent({
            operation: 'upload',
            ownerId: input.ownerId,
            sha256: input.sha256,
            mimeType: input.mimeType,
            objectKey,
            visibility,
          })
        : undefined,
      scanStatus: policy.scanRequired ? 'required' : 'not_required',
      moderationStatus: policy.moderationRequired ? 'pending' : 'not_required',
    };
  }

  requestUploadUrl(input: {
    assetType: StorageAssetType;
    ownerId: string;
    sha256: string;
    mimeType: string;
    sizeBytes?: number;
    filename?: string;
    visibility?: ObjectStorageVisibility;
    metadata?: Record<string, unknown>;
    expiresInSeconds?: number;
  }) {
    const assetType = this.normalizeAssetType(input.assetType);
    const ownerId = this.requiredText(input.ownerId, 'ownerId');
    const sha256 = this.requiredText(input.sha256, 'sha256');
    const mimeType = this.requiredText(input.mimeType, 'mimeType');
    const sizeBytes = this.optionalPositiveInt(input.sizeBytes, 'sizeBytes');
    const policy = this.uploadPolicy();

    if (!this.isMimeAllowed(assetType, mimeType)) {
      throw new BadRequestException(
        `Unsupported mimeType for ${assetType}: ${mimeType}.`,
      );
    }

    if (sizeBytes !== undefined && sizeBytes > policy.maxBytes) {
      throw new BadRequestException(
        `Upload exceeds maxBytes policy (${policy.maxBytes}).`,
      );
    }

    const visibility =
      input.visibility ?? ASSET_TYPE_POLICIES[assetType].defaultVisibility;
    const objectKey = this.objectKeyFor({
      ownerId,
      sha256,
      visibility,
      assetType,
      filename: input.filename,
      mimeType,
    });
    const signedUrl = this.createSignedUrlIntent({
      operation: 'upload',
      ownerId,
      sha256,
      mimeType,
      objectKey,
      visibility,
      expiresInSeconds: input.expiresInSeconds,
    });
    const issuedAt = new Date().toISOString();
    const asset: StorageAssetRecord = {
      id: randomUUID(),
      assetType,
      ownerId,
      provider: policy.provider,
      bucket: signedUrl.bucket,
      objectKey,
      visibility,
      sha256,
      mimeType,
      sizeBytes,
      filename: this.optionalText(input.filename),
      status: 'upload_url_issued',
      scanStatus: policy.scanRequired ? 'required' : 'not_required',
      moderationStatus: policy.moderationRequired ? 'pending' : 'not_required',
      metadata: this.cloneMetadata(input.metadata),
      createdAt: issuedAt,
      updatedAt: issuedAt,
    };

    this.memoryAssets.set(asset.id, asset);
    this.memoryAssets.set(this.assetKey(asset.bucket, asset.objectKey), asset);

    return {
      asset,
      upload: signedUrl,
      policy: this.signedUrlPolicy(),
      providerInterface: this.providerInterface(),
    };
  }

  async completeUpload(input: {
    assetId?: string;
    ownerId: string;
    bucket?: string;
    objectKey?: string;
    sha256?: string;
    mimeType?: string;
    sizeBytes?: number;
    filename?: string;
    metadata?: Record<string, unknown>;
  }) {
    const ownerId = this.requiredText(input.ownerId, 'ownerId');
    const existing = await this.findAssetForCompletion(input);
    if (!existing) {
      throw new NotFoundException('Storage asset upload intent was not found.');
    }
    if (existing.ownerId !== ownerId) {
      throw new BadRequestException('Storage asset owner mismatch.');
    }

    if (
      this.providerAdapter instanceof LocalStorageProvider &&
      !(await this.providerAdapter.objectExists(existing.bucket, existing.objectKey))
    ) {
      throw new BadRequestException('Local storage object was not uploaded.');
    }

    const completedAt = new Date().toISOString();
    const record: StorageAssetRecord = {
      ...existing,
      sha256: this.optionalText(input.sha256) ?? existing.sha256,
      mimeType: this.optionalText(input.mimeType) ?? existing.mimeType,
      sizeBytes: this.optionalPositiveInt(input.sizeBytes, 'sizeBytes') ?? existing.sizeBytes,
      filename: this.optionalText(input.filename) ?? existing.filename,
      metadata: {
        ...(existing.metadata || {}),
        ...(input.metadata || {}),
        objectWrite: {
          verified: true,
          verifiedAt: completedAt,
          provider: existing.provider,
          bucket: existing.bucket,
          objectKey: existing.objectKey,
        },
        pipelineStatus: 'object_written',
      },
      status: 'uploaded',
      updatedAt: completedAt,
      completedAt,
    };

    const persisted = await this.persistAsset(record);
    return {
      asset: persisted,
      providerInterface: this.providerInterface(),
    };
  }

  async getDownloadUrl(input: {
    assetId?: string;
    ownerId?: string;
    bucket?: string;
    objectKey?: string;
    visibility?: ObjectStorageVisibility;
    expiresInSeconds?: number;
  }) {
    const asset = await this.findAssetForDownload(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    if (asset.visibility === 'private') {
      if (!input.ownerId) {
        throw new BadRequestException('Private storage asset owner auth is required.');
      }
      if (asset.ownerId !== input.ownerId) {
        throw new BadRequestException('Storage asset owner mismatch.');
      }
    }
    this.assertDownloadAllowed(asset);

    const download = this.createSignedUrlIntent({
      operation: 'download',
      ownerId: asset.ownerId,
      sha256: asset.sha256,
      objectKey: asset.objectKey,
      visibility: asset.visibility,
      expiresInSeconds: input.expiresInSeconds,
    });

    return {
      asset,
      download,
      providerInterface: this.providerInterface(),
    };
  }

  async getPlaybackUrl(input: {
    assetId?: string;
    ownerId?: string;
    bucket?: string;
    objectKey?: string;
    expiresInSeconds?: number;
  }) {
    const asset = await this.findAssetForDownload(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    this.assertPlaybackAllowed(asset);

    const playback = this.createSignedUrlIntent({
      operation: 'download',
      ownerId: asset.ownerId,
      sha256: asset.sha256,
      objectKey: asset.objectKey,
      visibility: asset.visibility,
      expiresInSeconds: input.expiresInSeconds,
    });

    return {
      asset,
      playback,
      providerInterface: this.providerInterface(),
    };
  }

  async getReadyPublicMediaAssetForOwner(input: {
    assetId?: string;
    ownerId?: string;
    allowedAssetTypes?: StorageAssetType[];
  }): Promise<StorageAssetRecord> {
    const assetId = this.optionalText(input.assetId);
    const ownerId = this.optionalText(input.ownerId);

    if (!assetId) {
      throw new BadRequestException('Storage asset id is required.');
    }

    if (!ownerId) {
      throw new BadRequestException('Storage asset owner id is required.');
    }

    const asset = await this.findAssetById(assetId);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }

    if (asset.ownerId !== ownerId) {
      throw new BadRequestException('Storage asset owner mismatch.');
    }

    const allowedAssetTypes = input.allowedAssetTypes?.length
      ? input.allowedAssetTypes
      : (['nestreel_video'] satisfies StorageAssetType[]);
    if (!allowedAssetTypes.includes(asset.assetType)) {
      throw new BadRequestException(
        'Storage asset type is not publishable for this surface.',
      );
    }

    this.assertPlaybackAllowed(asset);

    return asset;
  }

  async runScan(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
    scanner?: string;
    clean?: boolean;
    reason?: string;
  }) {
    const asset = await this.findAssetForMutation(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    if (asset.status === 'deleted') {
      throw new BadRequestException('Deleted storage asset cannot be scanned.');
    }

    const scanStartedAt = new Date().toISOString();
    const pending = await this.persistAsset({
      ...asset,
      scanStatus: 'pending',
      metadata: this.mergeMetadata(asset.metadata, {
        pipelineStatus: 'scan_pending',
        scan: {
          status: 'pending',
          scanner: input.scanner ?? 'lifenest-local-scan',
          scanStartedAt,
        },
      }),
      updatedAt: scanStartedAt,
    });
    const clean = input.clean ?? this.deterministicScanPasses(pending);
    const scannedAt = new Date().toISOString();
    const scan: MediaScanResult = {
      status: clean ? 'clean' : 'failed',
      scanner: input.scanner ?? 'lifenest-local-scan',
      scannedAt,
      reason: input.reason,
    };

    if (!clean) {
      const quarantined = await this.quarantineAsset({
        assetId: pending.id,
        reason: input.reason ?? 'media_scan_failed',
        scanResult: scan,
      });
      return {
        asset: quarantined.asset,
        scan,
        quarantine: quarantined.enforcement,
      };
    }

    return {
      asset: await this.persistAsset({
        ...pending,
        scanStatus: 'clean',
        metadata: this.mergeMetadata(pending.metadata, {
          pipelineStatus: 'scan_clean',
          scan,
        }),
        updatedAt: scannedAt,
      }),
      scan,
    };
  }

  async persistTranscodeManifest(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
    qualities?: Array<'240p' | '480p' | '720p'>;
    moderationStatus?: StorageAssetRecord['moderationStatus'];
  }) {
    const asset = await this.findAssetForMutation(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    if (!['passed', 'clean', 'not_required'].includes(asset.scanStatus)) {
      throw new BadRequestException('Storage asset scan must pass before transcode.');
    }
    if (asset.status === 'quarantined' || asset.status === 'deleted') {
      throw new BadRequestException('Storage asset cannot be transcoded.');
    }

    const startedAt = new Date().toISOString();
    const pending = await this.persistAsset({
      ...asset,
      metadata: this.mergeMetadata(asset.metadata, {
        pipelineStatus: 'transcode_pending',
        transcode: {
          status: 'pending',
          startedAt,
        },
      }),
      updatedAt: startedAt,
    });
    const manifest = await this.executeLocalTranscode(pending, input.qualities);
    const readyAt = new Date().toISOString();
    const moderationStatus = input.moderationStatus ?? pending.moderationStatus;
    const publishableModeration = ['approved', 'not_required'].includes(moderationStatus);
    const readyAsset = await this.persistAsset({
      ...pending,
      status: publishableModeration ? 'ready' : pending.status,
      scanStatus: pending.scanStatus === 'passed' ? 'passed' : 'clean',
      moderationStatus,
      metadata: this.mergeMetadata(pending.metadata, {
        pipelineStatus: publishableModeration ? 'ready' : 'manifest_ready',
        transcode: {
          status: 'transcoded',
          completedAt: readyAt,
          manifestObjectKey: manifest.manifestObjectKey,
        },
        manifest,
      }),
      updatedAt: readyAt,
    });

    return {
      asset: readyAsset,
      manifest,
    };
  }

  async quarantineAsset(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
    reason?: string;
    scanResult?: MediaScanResult;
  }) {
    const asset = await this.findAssetForMutation(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    const enforcedAt = new Date().toISOString();
    const enforcement = await this.deleteProviderObject(asset);
    const quarantined = await this.persistAsset({
      ...asset,
      status: 'quarantined',
      scanStatus: input.scanResult?.status === 'failed' ? 'failed' : 'quarantined',
      moderationStatus:
        asset.moderationStatus === 'approved' ? asset.moderationStatus : 'quarantined',
      metadata: this.mergeMetadata(asset.metadata, {
        pipelineStatus: 'quarantined',
        scan: input.scanResult ?? asset.metadata?.scan,
        quarantine: {
          reason: input.reason ?? 'media_quarantined',
          enforcedAt,
          providerDelete: enforcement,
        },
      }),
      updatedAt: enforcedAt,
    });

    return {
      asset: quarantined,
      enforcement,
    };
  }

  async deleteAsset(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
    reason?: string;
  }) {
    const asset = await this.findAssetForMutation(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    const deletedAt = new Date().toISOString();
    const enforcement = await this.deleteProviderObject(asset);
    const deleted = await this.persistAsset({
      ...asset,
      status: 'deleted',
      metadata: this.mergeMetadata(asset.metadata, {
        pipelineStatus: 'deleted',
        delete: {
          reason: input.reason ?? 'media_deleted',
          deletedAt,
          providerDelete: enforcement,
        },
      }),
      updatedAt: deletedAt,
    });

    return {
      asset: deleted,
      enforcement,
    };
  }

  createSignedUrlIntent(input: {
    operation: SignedUrlOperation;
    ownerId: string;
    sha256: string;
    mimeType?: string;
    objectKey?: string;
    visibility?: ObjectStorageVisibility;
    expiresInSeconds?: number;
    assetType?: StorageAssetType;
    filename?: string;
  }): ObjectStorageSignedUrlIntent & {
    providerInterface: ReturnType<StorageService['providerInterface']>;
    allowed: boolean;
    conditions: {
      privateRequiresOwnerAuth: boolean;
      publicRequiresReadyModeration: boolean;
      requireSha256Checksum: boolean;
    };
  } {
    const uploadPolicy = this.uploadPolicy();
    const signedUrlPolicy = this.signedUrlPolicy();
    const assetType = this.normalizeAssetType(input.assetType ?? 'credential_document');
    const visibility =
      input.visibility ?? ASSET_TYPE_POLICIES[assetType].defaultVisibility;
    const objectKey =
      input.objectKey ??
      this.objectKeyFor({
        ownerId: input.ownerId,
        sha256: input.sha256,
        visibility,
        assetType,
        filename: input.filename,
        mimeType: input.mimeType,
      });
    const requestedTtl = input.expiresInSeconds ?? signedUrlPolicy.defaultTtlSeconds;
    const expiresInSeconds = Math.min(
      Math.max(requestedTtl, 1),
      signedUrlPolicy.maxTtlSeconds,
    );
    const bucket = this.bucketFor(visibility);
    const uploadAllowed =
      input.operation !== 'upload' ||
      Boolean(input.mimeType && this.isMimeAllowed(assetType, input.mimeType));
    const providerIntent = this.safeSignedUrl({
      operation: input.operation,
      bucket,
      objectKey,
      visibility,
      expiresInSeconds,
      contentType: input.mimeType,
      sha256: input.sha256,
    });

    return {
      ...providerIntent,
      providerInterface: this.providerInterface(),
      allowed: uploadAllowed,
      conditions: {
        privateRequiresOwnerAuth: visibility === 'private',
        publicRequiresReadyModeration:
          visibility === 'public' &&
          signedUrlPolicy.download.publicRequiresReadyModeration,
        requireSha256Checksum:
          input.operation === 'upload' &&
          signedUrlPolicy.upload.requireSha256Checksum,
      },
    };
  }

  uploadReplay(input: { sha256?: string; ownerId?: string; mimeType?: string } = {}) {
    const policy = this.uploadPolicy();
    return {
      provider: policy.provider,
      objectKeyPrefix: `${policy.objectKeyPrefix}/room_recording`,
      signedUrlTtlSeconds: policy.signedUrlTtlSeconds,
      privacy: 'private',
      sha256: input.sha256,
      ownerId: input.ownerId,
      mimeType: input.mimeType,
    };
  }

  async writeLocalObject(token: string, bytes: Buffer) {
    if (!(this.providerAdapter instanceof LocalStorageProvider)) {
      throw new NotFoundException('Local storage provider is not active.');
    }

    return this.providerAdapter.writeObject(token, bytes);
  }

  async readLocalObject(token: string) {
    if (!(this.providerAdapter instanceof LocalStorageProvider)) {
      throw new NotFoundException('Local storage provider is not active.');
    }

    const object = await this.providerAdapter.readObject(token);
    const asset = await this.findAssetByObject(object.bucket, object.objectKey);
    if (asset) {
      this.assertDownloadAllowed(asset);
    }
    return object;
  }

  async writeObjectBytes(input: {
    bucket: string;
    objectKey: string;
    bytes: Buffer;
    contentType?: string;
    sha256?: string;
  }) {
    if (!this.providerAdapter.writeObjectBytes) {
      throw new ServiceUnavailableException(
        'Active storage provider does not support direct object writes.',
      );
    }

    return this.providerAdapter.writeObjectBytes(
      input.bucket,
      input.objectKey,
      input.bytes,
      {
        contentType: input.contentType,
        sha256: input.sha256,
      },
    );
  }

  private safeSignedUrl(input: Parameters<StorageProvider['createSignedUrlIntent']>[0]) {
    try {
      return this.providerAdapter.createSignedUrlIntent(input);
    } catch (error) {
      throw new ServiceUnavailableException(
        error instanceof Error
          ? error.message
          : 'Storage provider is not configured for signed URLs.',
      );
    }
  }

  private async persistAsset(record: StorageAssetRecord) {
    const prismaStorageAsset = this.prisma?.storageAsset;
    if (!prismaStorageAsset?.upsert) {
      this.memoryAssets.set(record.id, record);
      this.memoryAssets.set(this.assetKey(record.bucket, record.objectKey), record);
      return record;
    }

    const saved = await prismaStorageAsset.upsert({
      where: {
        bucket_objectKey: {
          bucket: record.bucket,
          objectKey: record.objectKey,
        },
      },
      update: {
        assetType: record.assetType,
        ownerId: record.ownerId,
        provider: record.provider,
        visibility: record.visibility,
        sha256: record.sha256,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes,
        filename: record.filename,
        status: record.status,
        scanStatus: record.scanStatus,
        moderationStatus: record.moderationStatus,
        metadata: record.metadata,
        completedAt: record.completedAt ? new Date(record.completedAt) : undefined,
      },
      create: {
        id: record.id,
        assetType: record.assetType,
        ownerId: record.ownerId,
        provider: record.provider,
        bucket: record.bucket,
        objectKey: record.objectKey,
        visibility: record.visibility,
        sha256: record.sha256,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes,
        filename: record.filename,
        status: record.status,
        scanStatus: record.scanStatus,
        moderationStatus: record.moderationStatus,
        metadata: record.metadata,
        completedAt: record.completedAt ? new Date(record.completedAt) : undefined,
      },
    });

    return this.toStorageAssetRecord(saved);
  }

  private async findAssetForCompletion(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
  }) {
    const assetId = this.optionalText(input.assetId);
    if (assetId) {
      return this.findAssetById(assetId);
    }

    const bucket = this.optionalText(input.bucket);
    const objectKey = this.optionalText(input.objectKey);
    if (bucket && objectKey) {
      return this.findAssetByObject(bucket, objectKey);
    }

    throw new BadRequestException('assetId or bucket/objectKey is required.');
  }

  private async findAssetForMutation(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
  }) {
    return this.findAssetForCompletion(input);
  }

  private async findAssetForDownload(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
    visibility?: ObjectStorageVisibility;
  }) {
    const assetId = this.optionalText(input.assetId);
    if (assetId) {
      return this.findAssetById(assetId);
    }

    const bucket = this.optionalText(input.bucket);
    const objectKey = this.optionalText(input.objectKey);
    if (bucket && objectKey) {
      const persisted = await this.findAssetByObject(bucket, objectKey);
      if (persisted) {
        return persisted;
      }

      return undefined;
    }

    throw new BadRequestException('assetId or bucket/objectKey is required.');
  }

  private async findAssetById(id: string) {
    const memory = this.memoryAssets.get(id);
    if (memory) {
      return memory;
    }

    const record = await this.prisma?.storageAsset?.findUnique?.({ where: { id } });
    return record ? this.toStorageAssetRecord(record) : undefined;
  }

  private async findAssetByObject(bucket: string, objectKey: string) {
    const memory = this.memoryAssets.get(this.assetKey(bucket, objectKey));
    if (memory) {
      return memory;
    }

    const record = await this.prisma?.storageAsset?.findUnique?.({
      where: {
        bucket_objectKey: {
          bucket,
          objectKey,
        },
      },
    });
    return record ? this.toStorageAssetRecord(record) : undefined;
  }

  private toStorageAssetRecord(record: any): StorageAssetRecord {
    return {
      id: record.id,
      assetType: record.assetType,
      ownerId: record.ownerId,
      provider: record.provider,
      bucket: record.bucket,
      objectKey: record.objectKey,
      visibility: record.visibility,
      sha256: record.sha256,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes ?? undefined,
      filename: record.filename ?? undefined,
      status: record.status,
      scanStatus: record.scanStatus,
      moderationStatus: record.moderationStatus,
      metadata: record.metadata ?? undefined,
      createdAt: this.iso(record.createdAt),
      updatedAt: this.iso(record.updatedAt),
      completedAt: record.completedAt ? this.iso(record.completedAt) : undefined,
    };
  }

  private assertDownloadAllowed(asset: StorageAssetRecord) {
    if (asset.status === 'upload_url_issued') {
      throw new BadRequestException('Storage asset upload is not complete.');
    }

    if (asset.status === 'quarantined' || asset.status === 'deleted') {
      throw new BadRequestException('Storage asset is not available for download.');
    }

    if (asset.scanStatus === 'failed' || asset.scanStatus === 'quarantined') {
      throw new BadRequestException('Storage asset scan state blocks download.');
    }

    if (asset.moderationStatus === 'rejected' || asset.moderationStatus === 'quarantined') {
      throw new BadRequestException('Storage asset moderation state blocks download.');
    }

    if (asset.visibility === 'public' && !this.isPublicPlaybackReady(asset)) {
      throw new BadRequestException('Public storage asset is not ready for playback.');
    }
  }

  private assertPlaybackAllowed(asset: StorageAssetRecord) {
    if (asset.visibility !== 'public') {
      throw new BadRequestException('Private storage asset is not playable.');
    }

    this.assertDownloadAllowed(asset);

    const pipelineStatus = asset.metadata?.pipelineStatus;
    if (pipelineStatus !== 'ready') {
      throw new BadRequestException('Storage asset pipeline is not ready for playback.');
    }

    const manifest = asset.metadata?.manifest as MediaPipelineManifest | undefined;
    if (
      !manifest ||
      !manifest.persisted ||
      !manifest.objectsWritten ||
      !manifest.publicPlaybackAllowed
    ) {
      throw new BadRequestException('Storage asset manifest is not ready for playback.');
    }
  }

  private isPublicPlaybackReady(asset: StorageAssetRecord) {
    return (
      asset.status === 'ready' &&
      ['passed', 'clean', 'not_required'].includes(asset.scanStatus) &&
      ['approved', 'not_required'].includes(asset.moderationStatus)
    );
  }

  private async executeLocalTranscode(
    asset: StorageAssetRecord,
    qualities: Array<'240p' | '480p' | '720p'> = ['240p', '480p', '720p'],
  ): Promise<MediaPipelineManifest> {
    const baseObjectKey = asset.objectKey.replace(/\.[^.]+$/, '');
    const extension = asset.mimeType.includes('quicktime') ? 'mov' : 'mp4';
    const renditions: MediaPipelineManifest['renditions'] = [];

    for (const quality of qualities) {
      const objectKey = `${baseObjectKey}/${quality}.${extension}`;
      const bytes = Buffer.from(
        JSON.stringify({
          sourceObjectKey: asset.objectKey,
          quality,
          sha256: asset.sha256,
          generatedAt: new Date().toISOString(),
        }),
      );
      const written = await this.writeObjectBytes({
        bucket: asset.bucket,
        objectKey,
        bytes,
        contentType: asset.mimeType,
        sha256: asset.sha256,
      });

      renditions.push({
        quality,
        objectKey,
        mimeType: asset.mimeType,
        sizeBytes: written.sizeBytes,
        persisted: true,
        objectWritten: true,
      });
    }

    const manifestObjectKey = `${baseObjectKey}/manifest.json`;
    const manifest: MediaPipelineManifest = {
      manifestKind: 'local_media_pipeline_manifest',
      sourceObjectKey: asset.objectKey,
      manifestObjectKey,
      sha256: asset.sha256,
      visibility: asset.visibility,
      persisted: false,
      objectsWritten: false,
      publicPlaybackAllowed: false,
      renditions,
    };
    await this.writeObjectBytes({
      bucket: asset.bucket,
      objectKey: manifestObjectKey,
      bytes: Buffer.from(JSON.stringify(manifest, null, 2)),
      contentType: 'application/json',
      sha256: asset.sha256,
    });

    return {
      ...manifest,
      persisted: true,
      objectsWritten: renditions.every((rendition) => rendition.objectWritten),
      publicPlaybackAllowed: asset.visibility === 'public',
    };
  }

  private async deleteProviderObject(
    asset: StorageAssetRecord,
  ): Promise<StorageObjectDeleteEnforcement> {
    const objects: StorageObjectDeleteEnforcement['objects'] = [];
    for (const target of this.providerDeleteTargets(asset)) {
      objects.push(await this.deleteProviderTarget(target.bucket, target.objectKey));
    }

    const source = objects[0] ?? {
      bucket: asset.bucket,
      objectKey: asset.objectKey,
      deleted: false,
      tombstone: true,
    };

    return {
      bucket: source.bucket,
      objectKey: source.objectKey,
      deleted: objects.length > 0 && objects.every((object) => object.deleted),
      tombstone:
        objects.length === 0 ||
        objects.some((object) => object.tombstone || !object.deleted),
      objects,
    };
  }

  private async deleteProviderTarget(bucket: string, objectKey: string) {
    if (!this.providerAdapter.deleteObject) {
      return {
        bucket,
        objectKey,
        deleted: false,
        tombstone: true,
      };
    }

    try {
      return await this.providerAdapter.deleteObject(bucket, objectKey);
    } catch (error) {
      return {
        bucket,
        objectKey,
        deleted: false,
        tombstone: true,
        error: error instanceof Error ? error.message : 'provider_delete_failed',
      };
    }
  }

  private providerDeleteTargets(asset: StorageAssetRecord) {
    const targets = new Map<string, { bucket: string; objectKey: string }>();
    const addTarget = (objectKey: unknown) => {
      if (typeof objectKey !== 'string' || !objectKey.trim()) {
        return;
      }
      const target = {
        bucket: asset.bucket,
        objectKey,
      };
      targets.set(this.assetKey(target.bucket, target.objectKey), target);
    };

    addTarget(asset.objectKey);
    const manifest = this.pipelineManifest(asset);
    addTarget(manifest?.manifestObjectKey);
    for (const rendition of manifest?.renditions ?? []) {
      addTarget(rendition.objectKey);
    }

    return [...targets.values()];
  }

  private pipelineManifest(asset: StorageAssetRecord) {
    const manifest = asset.metadata?.manifest;
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      return undefined;
    }

    return manifest as MediaPipelineManifest;
  }

  private deterministicScanPasses(asset: StorageAssetRecord) {
    const haystack = [
      asset.sha256,
      asset.objectKey,
      asset.filename,
      asset.metadata?.scanVerdict,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return !/(virus|malware|abuse|fail|quarantine)/.test(haystack);
  }

  private objectKeyFor(input: {
    ownerId: string;
    sha256: string;
    visibility: ObjectStorageVisibility;
    assetType: StorageAssetType;
    filename?: string;
    mimeType?: string;
  }) {
    const policy = this.uploadPolicy();
    const prefix =
      input.visibility === 'private' ? policy.objectKeyPrefix : 'media/public';
    const owner = safeObjectSegment(input.ownerId);
    const sha = safeObjectSegment(input.sha256);
    const extension = extensionFor(input.filename, input.mimeType);
    return `${prefix}/${input.assetType}/${owner}/${sha}${extension}`;
  }

  private bucketFor(visibility: ObjectStorageVisibility) {
    const policy = this.uploadPolicy();
    return visibility === 'public' ? policy.publicBucket : policy.privateBucket;
  }

  private normalizeAssetType(value: unknown): StorageAssetType {
    const normalized = `${value || ''}`.trim() as StorageAssetType;
    if (!Object.prototype.hasOwnProperty.call(ASSET_TYPE_POLICIES, normalized)) {
      throw new BadRequestException(`Unsupported storage assetType: ${value}.`);
    }
    return normalized;
  }

  private isMimeAllowed(assetType: StorageAssetType, mimeType: string) {
    const allowed = ASSET_TYPE_POLICIES[assetType].mimeTypes;
    return allowed.includes(`${mimeType || ''}`.trim().toLowerCase());
  }

  private selectedProvider(): StorageProviderName {
    const raw = `${process.env.STORAGE_PROVIDER || process.env.OBJECT_STORAGE_PROVIDER || 'local'}`
      .trim()
      .toLowerCase();
    if (raw === 'cloudflare_r2' || raw === 'r2') {
      return 'r2';
    }
    if (raw === 's3' || raw === 's3_compatible') {
      return 's3';
    }
    return 'local';
  }

  private allowedMimeTypes() {
    const configured = `${process.env.MEDIA_ALLOWED_MIME_TYPES || ''}`
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    return configured.length ? configured : [...DEFAULT_ALLOWED_MIME_TYPES];
  }

  private requiredText(value: unknown, label: string) {
    const text = this.optionalText(value);
    if (!text) {
      throw new BadRequestException(`${label} is required.`);
    }
    return text;
  }

  private optionalText(value: unknown) {
    const text = `${value ?? ''}`.trim();
    return text || undefined;
  }

  private optionalPositiveInt(value: unknown, label: string) {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    const numeric = Number(value);
    if (!Number.isInteger(numeric) || numeric < 0) {
      throw new BadRequestException(`${label} must be a positive integer.`);
    }
    return numeric;
  }

  private cloneMetadata(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }
    return { ...(value as Record<string, unknown>) };
  }

  private mergeMetadata(
    current: Record<string, unknown> | undefined,
    next: Record<string, unknown>,
  ) {
    return {
      ...(current || {}),
      ...next,
    };
  }

  private assetKey(bucket: string, objectKey: string) {
    return `${bucket}:${objectKey}`;
  }

  private iso(value: unknown) {
    return value instanceof Date ? value.toISOString() : `${value}`;
  }
}

function createStorageProvider(provider: StorageProviderName): StorageProvider {
  const region = process.env.OBJECT_STORAGE_REGION ?? defaultRegion(provider);
  if (provider === 'r2') {
    return new R2StorageProvider({
      endpoint: process.env.OBJECT_STORAGE_ENDPOINT,
      region,
      accessKeyId: process.env.OBJECT_STORAGE_ACCESS_KEY_ID,
      secretAccessKey: process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY,
    });
  }

  if (provider === 's3') {
    return new S3StorageProvider({
      endpoint: process.env.OBJECT_STORAGE_ENDPOINT,
      region,
      accessKeyId: process.env.OBJECT_STORAGE_ACCESS_KEY_ID,
      secretAccessKey: process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY,
    });
  }

  return new LocalStorageProvider({
    root: resolve(process.env.STORAGE_LOCAL_ROOT ?? '.data/storage'),
    baseUrl:
      process.env.STORAGE_LOCAL_BASE_URL ??
      `http://localhost:${process.env.PORT ?? 3000}/api/storage/local`,
    signingSecret:
      process.env.STORAGE_LOCAL_SIGNING_SECRET ??
      process.env.JWT_SECRET ??
      'development-local-storage-secret',
  });
}

function defaultRegion(provider: StorageProviderName) {
  return provider === 'r2' ? 'auto' : 'us-east-1';
}

function safeObjectSegment(value: string) {
  return `${value || ''}`
    .trim()
    .replace(/[^A-Za-z0-9._=-]/g, '_')
    .slice(0, 180);
}

function extensionFor(filename?: string, mimeType?: string) {
  const filenameExtension = `${filename || ''}`.match(/\.[A-Za-z0-9]{1,12}$/)?.[0];
  if (filenameExtension) {
    return filenameExtension.toLowerCase();
  }

  switch (`${mimeType || ''}`.toLowerCase()) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'application/pdf':
      return '.pdf';
    case 'video/mp4':
      return '.mp4';
    case 'video/quicktime':
      return '.mov';
    default:
      return '';
  }
}
