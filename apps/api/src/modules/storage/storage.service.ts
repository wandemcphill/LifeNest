import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Queue, QueueEvents, Worker, type Job } from 'bullmq';
import { randomUUID } from 'crypto';
import { resolve } from 'path';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  BULLMQ_QUEUE_POLICY,
  createBullMqConnectionOptions,
} from '../redis/queue-contracts';
import {
  LocalStorageProvider,
  ObjectStorageVisibility,
  R2StorageProvider,
  S3StorageProvider,
  SignedUrlOperation,
  StorageObjectMetadata,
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
  status:
    | 'upload_url_issued'
    | 'uploaded'
    | 'ready'
    | 'quarantined'
    | 'deleted'
    | 'rejected';
  scanStatus:
    | 'required'
    | 'not_required'
    | 'pending'
    | 'passed'
    | 'failed'
    | 'infected';
  moderationStatus:
    | 'pending'
    | 'not_required'
    | 'approved'
    | 'quarantined'
    | 'rejected';
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface StorageScanPayload {
  assetId: string;
  bucket: string;
  objectKey: string;
  requestedAt: string;
  reason: 'upload_completed' | 'manual_rescan';
}

export interface StorageScanResult {
  provider: string;
  verdict: 'clean' | 'infected';
  reason: string;
  checkedAt: string;
}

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
export class StorageService implements OnModuleInit, OnModuleDestroy {
  private readonly providerAdapter: StorageProvider;
  private readonly memoryAssets = new Map<string, StorageAssetRecord>();
  private scanQueue?: Queue;
  private scanEvents?: QueueEvents;
  private scanWorker?: Worker;

  constructor(@Optional() private readonly prisma?: PrismaService) {
    this.providerAdapter = createStorageProvider(this.selectedProvider());
  }

  async onModuleInit() {
    if (!this.storageScanQueueEnabled()) {
      return;
    }

    this.ensureScanQueue();
    if (this.storageScanWorkerEnabled()) {
      await this.startScanWorker();
    }
  }

  async onModuleDestroy() {
    await this.scanWorker?.close();
    await this.scanEvents?.close();
    await this.scanQueue?.close();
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
        requiredHeaders: ['content-type', 'x-amz-meta-sha256'],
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
    durationSeconds?: number;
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
    durationSeconds?: number;
  }) {
    const assetType = this.normalizeAssetType(input.assetType);
    const ownerId = this.requiredText(input.ownerId, 'ownerId');
    const sha256 = this.requiredText(input.sha256, 'sha256');
    const mimeType = this.requiredText(input.mimeType, 'mimeType');
    const sizeBytes = this.optionalPositiveInt(input.sizeBytes, 'sizeBytes');
    const policy = this.uploadPolicy();
    const durationSeconds =
      this.optionalPositiveNumber(input.durationSeconds, 'durationSeconds') ??
      this.metadataDurationSeconds(input.metadata);
    this.enforceUploadPolicy({
      assetType,
      mimeType,
      sizeBytes,
      durationSeconds,
    });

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
    durationSeconds?: number;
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

    const completedAt = new Date().toISOString();
    const finalMimeType = this.optionalText(input.mimeType) ?? existing.mimeType;
    const finalSizeBytes =
      this.optionalPositiveInt(input.sizeBytes, 'sizeBytes') ?? existing.sizeBytes;
    const finalDurationSeconds =
      this.optionalPositiveNumber(input.durationSeconds, 'durationSeconds') ??
      this.metadataDurationSeconds(input.metadata) ??
      this.metadataDurationSeconds(existing.metadata);
    this.enforceUploadPolicy({
      assetType: existing.assetType,
      mimeType: finalMimeType,
      sizeBytes: finalSizeBytes,
      durationSeconds: finalDurationSeconds,
    });

    const record: StorageAssetRecord = {
      ...existing,
      sha256: this.optionalText(input.sha256) ?? existing.sha256,
      mimeType: finalMimeType,
      sizeBytes: finalSizeBytes,
      filename: this.optionalText(input.filename) ?? existing.filename,
      metadata: {
        ...(existing.metadata || {}),
        ...(input.metadata || {}),
        ...(finalDurationSeconds === undefined
          ? {}
          : { durationSeconds: finalDurationSeconds }),
      },
      status: 'uploaded',
      scanStatus: this.uploadPolicy().scanRequired ? 'pending' : 'not_required',
      moderationStatus: this.uploadPolicy().moderationRequired
        ? 'pending'
        : 'not_required',
      updatedAt: completedAt,
      completedAt,
    };

    const verification = await this.verifyUploadedObject(record);
    const persisted = await this.persistAsset({
      ...record,
      metadata: {
        ...(record.metadata || {}),
        providerVerification: verification,
      },
    });
    const scanned = await this.processCompletedScan(persisted);
    return {
      asset: scanned,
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
    actorRole?: string;
  }) {
    const asset = await this.findAssetForDownload(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    this.assertDownloadAllowed(asset, input.ownerId, input.actorRole);

    const download = this.createSignedUrlIntent({
      operation: 'download',
      ownerId: asset.ownerId,
      sha256: asset.sha256,
      objectKey: asset.objectKey,
      visibility: asset.visibility,
      bucket: asset.bucket,
      expiresInSeconds: input.expiresInSeconds,
    });

    return {
      asset,
      download,
      providerInterface: this.providerInterface(),
    };
  }

  createSignedUrlIntent(input: {
    operation: SignedUrlOperation;
    ownerId: string;
    sha256: string;
    mimeType?: string;
    objectKey?: string;
    bucket?: string;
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
    const bucket = input.bucket ?? this.bucketFor(visibility);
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

    return this.providerAdapter.readObject(token);
  }

  async verifyObject(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
  }) {
    const asset = await this.findAssetForLifecycle(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    return this.providerAdapter.headObject(asset.bucket, asset.objectKey);
  }

  async scanAsset(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
    reason?: 'upload_completed' | 'manual_rescan';
  }) {
    const asset = await this.findAssetForLifecycle(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    if (asset.status === 'deleted') {
      throw new BadRequestException('Deleted storage assets cannot be scanned.');
    }
    if (asset.status === 'quarantined') {
      return {
        asset,
        scan: asset.metadata?.scanResult,
      };
    }

    const scan = await this.scanWithConfiguredProvider(asset);
    if (scan.verdict === 'infected') {
      const quarantined = await this.quarantineAssetRecord(asset, {
        reason: scan.reason,
        source: 'scanner',
        scan,
      });
      return {
        asset: quarantined,
        scan,
      };
    }

    const scannedAt = scan.checkedAt;
    const record: StorageAssetRecord = {
      ...asset,
      status: asset.status === 'ready' ? 'ready' : 'uploaded',
      scanStatus: 'passed',
      moderationStatus:
        asset.moderationStatus === 'not_required' ? 'not_required' : 'approved',
      updatedAt: scannedAt,
      metadata: {
        ...(asset.metadata || {}),
        scanResult: scan,
      },
    };
    return {
      asset: await this.persistAsset(record),
      scan,
    };
  }

  async quarantineAsset(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
    ownerId?: string;
    actorRole?: string;
    reason?: string;
  }) {
    const asset = await this.findAssetForLifecycle(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    this.assertLifecycleAccess(asset, input.ownerId, input.actorRole);
    return {
      asset: await this.quarantineAssetRecord(asset, {
        reason: input.reason || 'manual_quarantine',
        source: 'manual',
      }),
      providerInterface: this.providerInterface(),
    };
  }

  async deleteAsset(input: {
    assetId?: string;
    bucket?: string;
    objectKey?: string;
    ownerId?: string;
    actorRole?: string;
    reason?: string;
  }) {
    const asset = await this.findAssetForLifecycle(input);
    if (!asset) {
      throw new NotFoundException('Storage asset was not found.');
    }
    this.assertLifecycleAccess(asset, input.ownerId, input.actorRole);

    const deletedAt = new Date().toISOString();
    const deleteResult = await this.providerAdapter.deleteObject(
      asset.bucket,
      asset.objectKey,
    );
    if (!deleteResult.deleted) {
      throw new ServiceUnavailableException(
        'Storage provider did not confirm object deletion.',
      );
    }
    const record: StorageAssetRecord = {
      ...asset,
      status: 'deleted',
      visibility: 'private',
      updatedAt: deletedAt,
      metadata: {
        ...(asset.metadata || {}),
        deletedAt,
        deleteReason: input.reason || 'manual_delete',
        providerDelete: deleteResult,
      },
    };
    return {
      asset: await this.persistAsset(record),
      providerInterface: this.providerInterface(),
    };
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

  private async verifyUploadedObject(record: StorageAssetRecord) {
    const metadata = await this.providerAdapter.headObject(
      record.bucket,
      record.objectKey,
    );
    const mismatch = this.objectVerificationMismatch(record, metadata);
    if (!metadata.exists || mismatch) {
      await this.providerAdapter.deleteObject(record.bucket, record.objectKey).catch(
        () => undefined,
      );
      await this.persistAsset({
        ...record,
        status: 'rejected',
        scanStatus: 'failed',
        moderationStatus: 'rejected',
        updatedAt: new Date().toISOString(),
        completedAt: undefined,
        metadata: {
          ...(record.metadata || {}),
          providerVerification: metadata,
          rejectionReason: mismatch || 'object_missing_after_upload',
        },
      }).catch(() => undefined);
      throw new BadRequestException(
        mismatch
          ? `Uploaded object failed verification: ${mismatch}.`
          : 'Uploaded object was not found in storage.',
      );
    }

    return {
      ...metadata,
      verifiedAt: new Date().toISOString(),
    };
  }

  private objectVerificationMismatch(
    record: StorageAssetRecord,
    metadata: StorageObjectMetadata,
  ) {
    if (!metadata.exists) {
      return 'missing';
    }
    if (
      record.sizeBytes !== undefined &&
      metadata.sizeBytes !== undefined &&
      record.sizeBytes !== metadata.sizeBytes
    ) {
      return `size_bytes_expected_${record.sizeBytes}_actual_${metadata.sizeBytes}`;
    }
    if (
      metadata.contentType &&
      record.mimeType &&
      normalizeMime(metadata.contentType) !== normalizeMime(record.mimeType)
    ) {
      return `mime_expected_${normalizeMime(record.mimeType)}_actual_${normalizeMime(metadata.contentType)}`;
    }
    const expectedChecksum = normalizeSha256(record.sha256);
    const actualChecksum = normalizeSha256(
      metadata.computedSha256 ?? metadata.sha256,
    );
    if (expectedChecksum && !actualChecksum) {
      return 'checksum_missing';
    }
    if (expectedChecksum && actualChecksum && expectedChecksum !== actualChecksum) {
      return 'checksum_mismatch';
    }
    if (
      !expectedChecksum &&
      metadata.sha256 &&
      record.sha256 &&
      metadata.sha256.trim() !== record.sha256.trim()
    ) {
      return 'checksum_mismatch';
    }
    return undefined;
  }

  private async processCompletedScan(record: StorageAssetRecord) {
    if (record.scanStatus === 'not_required') {
      return this.persistAsset({
        ...record,
        moderationStatus:
          record.moderationStatus === 'not_required' ? 'not_required' : 'approved',
      });
    }

    if (this.storageScanQueueEnabled()) {
      await this.enqueueScan(record);
      return record;
    }

    const result = await this.scanAsset({
      assetId: record.id,
      reason: 'upload_completed',
    });
    return result.asset;
  }

  private async enqueueScan(asset: StorageAssetRecord) {
    const queue = this.ensureScanQueue();
    const payload: StorageScanPayload = {
      assetId: asset.id,
      bucket: asset.bucket,
      objectKey: asset.objectKey,
      requestedAt: new Date().toISOString(),
      reason: 'upload_completed',
    };
    return queue.add('scan-storage-asset', payload, {
      ...BULLMQ_QUEUE_POLICY,
      jobId: `storage-scan:${asset.id}`,
    });
  }

  private ensureScanQueue() {
    if (this.scanQueue) {
      return this.scanQueue;
    }
    const queueName = this.scanQueueName();
    this.scanQueue = new Queue(queueName, {
      connection: createBullMqConnectionOptions() as any,
      prefix: process.env.BULLMQ_PREFIX ?? 'lifenest',
    });
    this.scanQueue.on('error', (error) => {
      console.error('[storage-scan] queue error', error);
    });
    this.scanEvents = new QueueEvents(queueName, {
      connection: createBullMqConnectionOptions() as any,
      prefix: process.env.BULLMQ_PREFIX ?? 'lifenest',
    });
    this.scanEvents.on('error', (error) => {
      console.error('[storage-scan] queue events error', error);
    });
    return this.scanQueue;
  }

  private async startScanWorker() {
    if (this.scanWorker) {
      return;
    }
    this.scanWorker = new Worker(
      this.scanQueueName(),
      (job: Job<StorageScanPayload>) => this.processScanJob(job),
      {
        connection: createBullMqConnectionOptions() as any,
        prefix: process.env.BULLMQ_PREFIX ?? 'lifenest',
        concurrency: Number(process.env.STORAGE_SCAN_CONCURRENCY ?? 2),
      },
    );
    this.scanWorker.on('error', (error) => {
      console.error('[storage-scan] worker error', error);
    });
    this.scanWorker.on('failed', (job, error) => {
      console.error('[storage-scan] job failed', {
        jobId: job?.id,
        assetId: job?.data?.assetId,
        error: error.message,
      });
    });
    await this.waitForScanWorkerReady(this.scanWorker);
  }

  private async waitForScanWorkerReady(worker: Worker) {
    const timeoutMs = Number(process.env.STORAGE_SCAN_READY_TIMEOUT_MS ?? 15_000);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        worker.waitUntilReady(),
        new Promise((_, reject) => {
          timeout = setTimeout(
            () =>
              reject(
                new Error(
                  `Storage scan worker did not become ready within ${timeoutMs}ms.`,
                ),
              ),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      if (timeout) {
        clearTimeout(timeout);
      }
    }
  }

  private async processScanJob(job: Job<StorageScanPayload>) {
    const payload = (job.data || {}) as Partial<StorageScanPayload>;
    if (!payload.assetId || !payload.bucket || !payload.objectKey) {
      throw new Error('Invalid storage scan payload.');
    }
    return this.scanAsset({
      assetId: payload.assetId,
      reason: payload.reason,
    });
  }

  private scanQueueName() {
    return process.env.STORAGE_SCAN_QUEUE_NAME || 'storage-asset-scan';
  }

  private storageScanQueueEnabled() {
    return (
      envFlag(process.env.STORAGE_SCAN_QUEUE_ENABLED) ||
      envFlag(process.env.STORAGE_SCAN_WORKER_ENABLED)
    );
  }

  private storageScanWorkerEnabled() {
    if (process.env.STORAGE_SCAN_WORKER_ENABLED !== undefined) {
      return envFlag(process.env.STORAGE_SCAN_WORKER_ENABLED);
    }

    const roles = `${process.env.LIFENEST_QUEUE_RUNTIME_ROLE || ''}`
      .split(',')
      .map((role) => role.trim().toLowerCase());
    return (
      this.storageScanQueueEnabled() &&
      (roles.includes('worker') || roles.includes('all'))
    );
  }

  private async scanWithConfiguredProvider(
    asset: StorageAssetRecord,
  ): Promise<StorageScanResult> {
    const checkedAt = new Date().toISOString();
    const provider = `${process.env.SCAN_PROVIDER || 'noop'}`.trim().toLowerCase();
    if (!provider || provider === 'noop') {
      return {
        provider: 'noop',
        verdict: 'clean',
        reason: 'noop scanner accepted asset',
        checkedAt,
      };
    }

    if (provider === 'denylist') {
      const infected = this.infectedChecksumSet().has(asset.sha256);
      return {
        provider,
        verdict: infected ? 'infected' : 'clean',
        reason: infected
          ? 'asset checksum matched SCAN_INFECTED_SHA256_LIST'
          : 'asset checksum was not denylisted',
        checkedAt,
      };
    }

    throw new ServiceUnavailableException(
      `Unsupported SCAN_PROVIDER: ${provider}.`,
    );
  }

  private infectedChecksumSet() {
    return new Set(
      `${process.env.SCAN_INFECTED_SHA256_LIST || ''}`
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
    );
  }

  private async quarantineAssetRecord(
    asset: StorageAssetRecord,
    input: { reason: string; source: 'scanner' | 'manual'; scan?: StorageScanResult },
  ) {
    const quarantinedAt = new Date().toISOString();
    return this.persistAsset({
      ...asset,
      status: 'quarantined',
      visibility: 'private',
      scanStatus: input.scan?.verdict === 'infected' ? 'infected' : 'failed',
      moderationStatus: 'quarantined',
      updatedAt: quarantinedAt,
      metadata: {
        ...(asset.metadata || {}),
        quarantine: {
          source: input.source,
          reason: input.reason,
          quarantinedAt,
        },
        ...(input.scan ? { scanResult: input.scan } : {}),
      },
    });
  }

  private assertDownloadAllowed(
    asset: StorageAssetRecord,
    ownerId?: string,
    actorRole?: string,
  ) {
    if (['deleted', 'quarantined', 'rejected'].includes(asset.status)) {
      throw new NotFoundException('Storage asset is not available.');
    }
    if (!['uploaded', 'ready'].includes(asset.status)) {
      throw new BadRequestException('Storage asset is not ready for download.');
    }
    if (asset.scanStatus !== 'passed' && asset.scanStatus !== 'not_required') {
      throw new BadRequestException('Storage asset has not passed scan.');
    }
    if (
      asset.visibility === 'public' &&
      !['approved', 'not_required'].includes(asset.moderationStatus)
    ) {
      throw new BadRequestException('Public storage asset is not moderation-ready.');
    }
    if (asset.visibility === 'private' && !this.canAccessPrivateAsset(asset, ownerId, actorRole)) {
      throw new BadRequestException('Storage asset owner mismatch.');
    }
  }

  private assertLifecycleAccess(
    asset: StorageAssetRecord,
    ownerId?: string,
    actorRole?: string,
  ) {
    if (this.canManageStorage(actorRole)) {
      return;
    }
    if (ownerId && asset.ownerId === ownerId) {
      return;
    }
    throw new BadRequestException('Storage asset owner mismatch.');
  }

  private canAccessPrivateAsset(
    asset: StorageAssetRecord,
    ownerId?: string,
    actorRole?: string,
  ) {
    return this.canManageStorage(actorRole) || Boolean(ownerId && asset.ownerId === ownerId);
  }

  private canManageStorage(actorRole?: string) {
    return ['admin', 'moderator'].includes(`${actorRole || ''}`.toLowerCase());
  }

  private enforceUploadPolicy(input: {
    assetType: StorageAssetType;
    mimeType: string;
    sizeBytes?: number;
    durationSeconds?: number;
  }) {
    const policy = this.uploadPolicy();
    if (!this.isMimeAllowed(input.assetType, input.mimeType)) {
      throw new BadRequestException(
        `Unsupported mimeType for ${input.assetType}: ${input.mimeType}.`,
      );
    }
    if (input.sizeBytes !== undefined && input.sizeBytes > policy.maxBytes) {
      throw new BadRequestException(
        `Upload exceeds maxBytes policy (${policy.maxBytes}).`,
      );
    }
    if (
      input.durationSeconds !== undefined &&
      input.durationSeconds > policy.maxDurationSeconds
    ) {
      throw new BadRequestException(
        `Upload exceeds maxDurationSeconds policy (${policy.maxDurationSeconds}).`,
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
      return this.findAssetByObject(bucket, objectKey);
    }

    throw new BadRequestException('assetId or bucket/objectKey is required.');
  }

  private async findAssetForLifecycle(input: {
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
    const normalized = normalizeMime(mimeType);
    return allowed.includes(normalized) && this.allowedMimeTypes().includes(normalized);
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

  private optionalPositiveNumber(value: unknown, label: string) {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new BadRequestException(`${label} must be a positive number.`);
    }
    return numeric;
  }

  private metadataDurationSeconds(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }
    const duration = (value as Record<string, unknown>).durationSeconds;
    return this.optionalPositiveNumber(duration, 'durationSeconds');
  }

  private cloneMetadata(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }
    return { ...(value as Record<string, unknown>) };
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

function envFlag(value: string | undefined) {
  return ['1', 'true', 'yes', 'enabled'].includes(
    `${value || ''}`.trim().toLowerCase(),
  );
}

function normalizeMime(value: string) {
  return `${value || ''}`.split(';')[0].trim().toLowerCase();
}

function normalizeSha256(value: string | undefined) {
  const normalized = `${value || ''}`.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(normalized) ? normalized : undefined;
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
