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
  status: 'upload_url_issued' | 'uploaded' | 'ready';
  scanStatus: 'required' | 'not_required' | 'pending' | 'passed';
  moderationStatus: 'pending' | 'not_required' | 'approved';
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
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
export class StorageService {
  private readonly providerAdapter: StorageProvider;
  private readonly memoryAssets = new Map<string, StorageAssetRecord>();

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
    const visibility = this.visibilityFor(assetType, input.visibility);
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

    const visibility = this.visibilityFor(assetType, input.visibility);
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
    if (asset.visibility === 'private' && (!input.ownerId || asset.ownerId !== input.ownerId)) {
      throw new BadRequestException('Storage asset owner mismatch.');
    }

    const download = this.createSignedUrlIntent({
      operation: 'download',
      ownerId: asset.ownerId,
      sha256: asset.sha256,
      objectKey: asset.objectKey,
      visibility: asset.visibility as ObjectStorageVisibility,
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
    const visibility = this.visibilityFor(assetType, input.visibility);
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

    return this.providerAdapter.readObject(token);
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

      const now = new Date().toISOString();
      return {
        id: this.assetKey(bucket, objectKey),
        assetType: 'chat_attachment' as const,
        ownerId: 'unknown',
        provider: this.uploadPolicy().provider,
        bucket,
        objectKey,
        visibility: 'private',
        sha256: 'unknown',
        mimeType: 'application/octet-stream',
        status: 'uploaded' as const,
        scanStatus: 'required' as const,
        moderationStatus: 'pending' as const,
        createdAt: now,
        updatedAt: now,
      };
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

  private visibilityFor(
    assetType: StorageAssetType,
    requested?: ObjectStorageVisibility,
  ): ObjectStorageVisibility {
    const policyVisibility = ASSET_TYPE_POLICIES[assetType].defaultVisibility;
    if (policyVisibility === 'private') {
      return 'private';
    }

    return requested === 'public' || requested === 'private' ? requested : policyVisibility;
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
