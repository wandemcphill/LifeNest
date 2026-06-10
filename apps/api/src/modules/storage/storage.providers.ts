import { createHmac, createHash, timingSafeEqual } from 'crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'fs/promises';
import { dirname, resolve, sep } from 'path';

export type StorageProviderName = 'r2' | 's3' | 'local';
export type ObjectStorageVisibility = 'private' | 'public';
export type SignedUrlOperation = 'upload' | 'download';
export type StorageProviderStatus = 'configured' | 'missing_configuration';
export type StorageSigningMode = 'aws_sigv4' | 'local_hmac';
type S3ObjectRequestMethod = 'PUT' | 'GET' | 'DELETE';

export interface StorageSignedUrlInput {
  operation: SignedUrlOperation;
  bucket: string;
  objectKey: string;
  visibility: ObjectStorageVisibility;
  expiresInSeconds: number;
  contentType?: string;
  sha256?: string;
}

export interface StorageSignedUrlIntent {
  provider: StorageProviderName;
  operation: SignedUrlOperation;
  bucket: string;
  objectKey: string;
  visibility: ObjectStorageVisibility;
  expiresInSeconds: number;
  method: 'PUT' | 'GET';
  url: string;
  status: StorageProviderStatus;
  requiredHeaders: Record<string, string>;
}

export interface StorageProviderDescription {
  provider: StorageProviderName;
  status: StorageProviderStatus;
  signing: StorageSigningMode;
  writesObjects: true;
  endpoint?: string;
  region?: string;
  root?: string;
}

export interface StorageProvider {
  readonly provider: StorageProviderName;
  describe(): StorageProviderDescription;
  createSignedUrlIntent(input: StorageSignedUrlInput): StorageSignedUrlIntent;
  writeObjectBytes?(
    bucket: string,
    objectKey: string,
    bytes: Buffer,
    metadata?: StorageObjectWriteMetadata,
  ): Promise<StorageObjectWriteResult>;
  readObjectBytes?(
    bucket: string,
    objectKey: string,
  ): Promise<StorageObjectReadResult>;
  deleteObject?(bucket: string, objectKey: string): Promise<StorageObjectDeleteResult>;
}

export interface StorageObjectWriteMetadata {
  contentType?: string;
  sha256?: string;
}

export interface StorageObjectWriteResult {
  bucket: string;
  objectKey: string;
  contentType?: string;
  sha256?: string;
  sizeBytes: number;
  deleted?: false;
}

export interface StorageObjectReadResult {
  bucket: string;
  objectKey: string;
  contentType: string;
  sizeBytes: number;
  bytes: Buffer;
}

export interface StorageObjectDeleteResult {
  bucket: string;
  objectKey: string;
  deleted: boolean;
  tombstone: boolean;
}

export interface S3CompatibleStorageProviderOptions {
  provider: 'r2' | 's3';
  endpoint?: string;
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}

export interface LocalStorageProviderOptions {
  root: string;
  baseUrl: string;
  signingSecret: string;
}

const AWS_ALGORITHM = 'AWS4-HMAC-SHA256';
const UNSIGNED_PAYLOAD = 'UNSIGNED-PAYLOAD';

export class S3CompatibleStorageProvider implements StorageProvider {
  readonly provider: 'r2' | 's3';

  constructor(private readonly options: S3CompatibleStorageProviderOptions) {
    this.provider = options.provider;
  }

  describe(): StorageProviderDescription {
    return {
      provider: this.provider,
      status: this.isConfigured() ? 'configured' : 'missing_configuration',
      signing: 'aws_sigv4',
      writesObjects: true,
      endpoint: this.options.endpoint,
      region: this.options.region,
    };
  }

  createSignedUrlIntent(input: StorageSignedUrlInput): StorageSignedUrlIntent {
    if (!this.isConfigured()) {
      throw new Error(`${this.provider} storage is missing endpoint or credentials.`);
    }

    const method = input.operation === 'upload' ? 'PUT' : 'GET';
    const endpoint = this.endpointFor(input.bucket, input.objectKey);
    const now = new Date();
    const amzDate = isoAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${this.options.region}/s3/aws4_request`;
    const credential = `${this.options.accessKeyId}/${credentialScope}`;
    const headers = this.signedHeadersFor(input, endpoint.hostname);
    const signedHeaderNames = Object.keys(headers).sort();
    const signedHeaders = signedHeaderNames.join(';');
    const searchParams = new URLSearchParams({
      'X-Amz-Algorithm': AWS_ALGORITHM,
      'X-Amz-Credential': credential,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': `${input.expiresInSeconds}`,
      'X-Amz-SignedHeaders': signedHeaders,
      'X-Amz-Content-Sha256': UNSIGNED_PAYLOAD,
    });
    const canonicalUri = endpoint.pathname;
    const canonicalQueryString = sortedQuery(searchParams);
    const canonicalHeaders = signedHeaderNames
      .map((name) => `${name}:${headers[name]}\n`)
      .join('');
    const canonicalRequest = [
      method,
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      UNSIGNED_PAYLOAD,
    ].join('\n');
    const stringToSign = [
      AWS_ALGORITHM,
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');
    const signingKey = this.signingKey(dateStamp);
    const signature = hmacHex(signingKey, stringToSign);
    searchParams.set('X-Amz-Signature', signature);
    endpoint.search = sortedQuery(searchParams);

    return {
      provider: this.provider,
      operation: input.operation,
      bucket: input.bucket,
      objectKey: input.objectKey,
      visibility: input.visibility,
      expiresInSeconds: input.expiresInSeconds,
      method,
      url: endpoint.toString(),
      status: 'configured',
      requiredHeaders: this.requiredClientHeaders(input),
    };
  }

  async writeObjectBytes(
    bucket: string,
    objectKey: string,
    bytes: Buffer,
    metadata: StorageObjectWriteMetadata = {},
  ): Promise<StorageObjectWriteResult> {
    await this.executeObjectRequest('PUT', bucket, objectKey, {
      body: bytes,
      headers: {
        ...(metadata.contentType ? { 'content-type': metadata.contentType } : {}),
        ...(metadata.sha256 ? { 'x-amz-checksum-sha256': metadata.sha256 } : {}),
      },
      payloadHash: sha256Hex(bytes),
    });

    return {
      bucket,
      objectKey,
      contentType: metadata.contentType,
      sha256: metadata.sha256,
      sizeBytes: bytes.length,
      deleted: false,
    };
  }

  async readObjectBytes(
    bucket: string,
    objectKey: string,
  ): Promise<StorageObjectReadResult> {
    const response = await this.executeObjectRequest('GET', bucket, objectKey, {
      payloadHash: UNSIGNED_PAYLOAD,
    });
    const bytes = Buffer.from(await response.arrayBuffer());

    return {
      bucket,
      objectKey,
      contentType: response.headers.get('content-type') || contentTypeForObjectKey(objectKey),
      sizeBytes: bytes.length,
      bytes,
    };
  }

  async deleteObject(bucket: string, objectKey: string): Promise<StorageObjectDeleteResult> {
    await this.executeObjectRequest('DELETE', bucket, objectKey, {
      payloadHash: sha256Hex(''),
    });

    return {
      bucket,
      objectKey,
      deleted: true,
      tombstone: false,
    };
  }

  private endpointFor(bucket: string, objectKey: string) {
    const encodedKey = encodeObjectPath(objectKey);
    const endpoint = `${this.options.endpoint || ''}`.trim();
    if (endpoint) {
      const base = new URL(endpoint.endsWith('/') ? endpoint : `${endpoint}/`);
      base.pathname = joinUrlPath(base.pathname, bucket, encodedKey);
      return base;
    }

    const region = this.options.region || 'us-east-1';
    const url = new URL(`https://${bucket}.s3.${region}.amazonaws.com/`);
    url.pathname = joinUrlPath(url.pathname, encodedKey);
    return url;
  }

  private signedHeadersFor(input: StorageSignedUrlInput, host: string) {
    const headers: Record<string, string> = {
      host,
    };

    if (input.operation === 'upload') {
      if (input.contentType) {
        headers['content-type'] = input.contentType;
      }
      if (input.sha256) {
        headers['x-amz-checksum-sha256'] = input.sha256;
      }
    }

    return headers;
  }

  private requiredClientHeaders(input: StorageSignedUrlInput) {
    if (input.operation !== 'upload') {
      return {};
    }

    return {
      ...(input.contentType ? { 'content-type': input.contentType } : {}),
      ...(input.sha256 ? { 'x-amz-checksum-sha256': input.sha256 } : {}),
    };
  }

  private async executeObjectRequest(
    method: S3ObjectRequestMethod,
    bucket: string,
    objectKey: string,
    input: {
      body?: Buffer;
      headers?: Record<string, string>;
      payloadHash: string;
    },
  ) {
    if (!this.isConfigured()) {
      throw new Error(`${this.provider} storage is missing endpoint or credentials.`);
    }
    if (typeof fetch !== 'function') {
      throw new Error('Runtime fetch is required for object storage execution.');
    }

    const endpoint = this.endpointFor(bucket, objectKey);
    const request = this.signedHeaderRequest(method, endpoint, input);
    const response = await fetch(endpoint, {
      method,
      headers: request.headers,
      body: input.body ? new Uint8Array(input.body) : undefined,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(
        `${this.provider} ${method} ${bucket}/${objectKey} failed with ${response.status} ${response.statusText}${
          detail ? `: ${detail.slice(0, 500)}` : ''
        }`,
      );
    }

    return response;
  }

  private signedHeaderRequest(
    method: S3ObjectRequestMethod,
    endpoint: URL,
    input: {
      headers?: Record<string, string>;
      payloadHash: string;
    },
  ) {
    const now = new Date();
    const amzDate = isoAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${this.options.region}/s3/aws4_request`;
    const headers = canonicalizeHeaders({
      ...(input.headers || {}),
      host: endpoint.hostname,
      'x-amz-content-sha256': input.payloadHash,
      'x-amz-date': amzDate,
    });
    const signedHeaderNames = Object.keys(headers).sort();
    const signedHeaders = signedHeaderNames.join(';');
    const canonicalHeaders = signedHeaderNames
      .map((name) => `${name}:${headers[name]}\n`)
      .join('');
    const canonicalRequest = [
      method,
      endpoint.pathname,
      endpoint.searchParams.toString(),
      canonicalHeaders,
      signedHeaders,
      input.payloadHash,
    ].join('\n');
    const stringToSign = [
      AWS_ALGORITHM,
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');
    const signature = hmacHex(this.signingKey(dateStamp), stringToSign);

    return {
      headers: {
        ...headers,
        authorization: `${AWS_ALGORITHM} Credential=${this.options.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
    };
  }

  private signingKey(dateStamp: string) {
    const dateKey = hmacBuffer(`AWS4${this.options.secretAccessKey}`, dateStamp);
    const dateRegionKey = hmacBuffer(dateKey, this.options.region);
    const dateRegionServiceKey = hmacBuffer(dateRegionKey, 's3');
    return hmacBuffer(dateRegionServiceKey, 'aws4_request');
  }

  private isConfigured() {
    const hasCredentials = Boolean(
      this.options.accessKeyId && this.options.secretAccessKey,
    );
    const endpointRequired = this.provider === 'r2';
    return hasCredentials && (!endpointRequired || Boolean(this.options.endpoint));
  }
}

export class R2StorageProvider extends S3CompatibleStorageProvider {
  constructor(options: Omit<S3CompatibleStorageProviderOptions, 'provider'>) {
    super({ ...options, provider: 'r2' });
  }
}

export class S3StorageProvider extends S3CompatibleStorageProvider {
  constructor(options: Omit<S3CompatibleStorageProviderOptions, 'provider'>) {
    super({ ...options, provider: 's3' });
  }
}

export class LocalStorageProvider implements StorageProvider {
  readonly provider = 'local' as const;

  constructor(private readonly options: LocalStorageProviderOptions) {}

  describe(): StorageProviderDescription {
    return {
      provider: this.provider,
      status: 'configured',
      signing: 'local_hmac',
      writesObjects: true,
      endpoint: this.options.baseUrl,
      root: this.options.root,
    };
  }

  createSignedUrlIntent(input: StorageSignedUrlInput): StorageSignedUrlIntent {
    const method = input.operation === 'upload' ? 'PUT' : 'GET';
    const token = this.signToken({
      operation: input.operation,
      bucket: input.bucket,
      objectKey: input.objectKey,
      visibility: input.visibility,
      contentType: input.contentType,
      sha256: input.sha256,
      expiresAt: Math.floor(Date.now() / 1000) + input.expiresInSeconds,
    });

    return {
      provider: this.provider,
      operation: input.operation,
      bucket: input.bucket,
      objectKey: input.objectKey,
      visibility: input.visibility,
      expiresInSeconds: input.expiresInSeconds,
      method,
      url: `${this.options.baseUrl}/${input.operation}/${token}`,
      status: 'configured',
      requiredHeaders:
        input.operation === 'upload'
          ? {
              ...(input.contentType ? { 'content-type': input.contentType } : {}),
              ...(input.sha256 ? { 'x-amz-checksum-sha256': input.sha256 } : {}),
            }
          : {},
    };
  }

  async writeObject(token: string, bytes: Buffer) {
    const payload = this.verifyToken(token, 'upload');
    return this.writeObjectBytes(payload.bucket, payload.objectKey, bytes, {
      contentType: payload.contentType,
      sha256: payload.sha256,
    });
  }

  async readObject(token: string) {
    const payload = this.verifyToken(token, 'download');
    return this.readObjectBytes(payload.bucket, payload.objectKey);
  }

  async writeObjectBytes(
    bucket: string,
    objectKey: string,
    bytes: Buffer,
    metadata: StorageObjectWriteMetadata = {},
  ) {
    const target = this.objectPath(bucket, objectKey);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);

    return {
      bucket,
      objectKey,
      contentType: metadata.contentType,
      sha256: metadata.sha256,
      sizeBytes: bytes.length,
      deleted: false as const,
    };
  }

  async readObjectBytes(bucket: string, objectKey: string) {
    const target = this.objectPath(bucket, objectKey);
    const [bytes, stats] = await Promise.all([readFile(target), stat(target)]);

    return {
      bucket,
      objectKey,
      contentType: contentTypeForObjectKey(objectKey),
      sizeBytes: stats.size,
      bytes,
    };
  }

  async deleteObject(bucket: string, objectKey: string) {
    await rm(this.objectPath(bucket, objectKey), { force: true });
    return {
      bucket,
      objectKey,
      deleted: true,
      tombstone: false,
    };
  }

  async objectExists(bucket: string, objectKey: string) {
    try {
      await stat(this.objectPath(bucket, objectKey));
      return true;
    } catch {
      return false;
    }
  }

  private signToken(payload: LocalStorageTokenPayload) {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = createHmac('sha256', this.options.signingSecret)
      .update(body)
      .digest('base64url');
    return `${body}.${signature}`;
  }

  private verifyToken(token: string, operation: SignedUrlOperation) {
    const [body, signature] = `${token || ''}`.split('.');
    if (!body || !signature) {
      throw new Error('Invalid storage token.');
    }

    const expected = createHmac('sha256', this.options.signingSecret)
      .update(body)
      .digest('base64url');
    const expectedBuffer = Buffer.from(expected);
    const actualBuffer = Buffer.from(signature);
    if (
      expectedBuffer.length !== actualBuffer.length ||
      !timingSafeEqual(expectedBuffer, actualBuffer)
    ) {
      throw new Error('Invalid storage token signature.');
    }

    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.operation !== operation) {
      throw new Error('Storage token operation mismatch.');
    }
    if (!payload.expiresAt || payload.expiresAt < Math.floor(Date.now() / 1000)) {
      throw new Error('Storage token has expired.');
    }

    return payload as LocalStorageTokenPayload;
  }

  private objectPath(bucket: string, objectKey: string) {
    const safeBucket = safePathPart(bucket, 'bucket');
    const safeSegments = objectKey
      .split('/')
      .filter(Boolean)
      .map((segment) => safePathPart(segment, 'objectKey'));
    const root = resolve(this.options.root, safeBucket);
    const target = resolve(root, ...safeSegments);
    if (target !== root && !target.startsWith(`${root}${sep}`)) {
      throw new Error('Object key escapes local storage root.');
    }
    return target;
  }
}

interface LocalStorageTokenPayload {
  operation: SignedUrlOperation;
  bucket: string;
  objectKey: string;
  visibility: ObjectStorageVisibility;
  contentType?: string;
  sha256?: string;
  expiresAt: number;
}

function isoAmzDate(now: Date) {
  return now.toISOString().replace(/[:-]|\.\d{3}/g, '');
}

function sha256Hex(value: string | Buffer) {
  return createHash('sha256').update(value).digest('hex');
}

function hmacBuffer(key: string | Buffer, value: string) {
  return createHmac('sha256', key).update(value).digest();
}

function hmacHex(key: Buffer, value: string) {
  return createHmac('sha256', key).update(value).digest('hex');
}

function sortedQuery(params: URLSearchParams) {
  return [...params.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value).replace(/%20/g, '+')}`,
    )
    .join('&');
}

function encodeObjectPath(objectKey: string) {
  return objectKey
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function joinUrlPath(...parts: string[]) {
  return parts
    .flatMap((part) => part.split('/'))
    .filter(Boolean)
    .join('/')
    .replace(/^/, '/');
}

function canonicalizeHeaders(headers: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(headers)
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => [
        name.toLowerCase(),
        `${value}`.trim().replace(/\s+/g, ' '),
      ]),
  );
}

function contentTypeForObjectKey(objectKey: string) {
  const lower = objectKey.toLowerCase();
  if (lower.endsWith('.json')) {
    return 'application/json';
  }
  if (lower.endsWith('.m3u8')) {
    return 'application/vnd.apple.mpegurl';
  }
  if (lower.endsWith('.mp4')) {
    return 'video/mp4';
  }
  if (lower.endsWith('.mov')) {
    return 'video/quicktime';
  }
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  if (lower.endsWith('.png')) {
    return 'image/png';
  }
  if (lower.endsWith('.pdf')) {
    return 'application/pdf';
  }
  return 'application/octet-stream';
}

function safePathPart(value: string, label: string) {
  const text = `${value || ''}`.trim();
  if (!text || text === '.' || text === '..' || /[\\/:]/.test(text)) {
    throw new Error(`Unsafe ${label} segment.`);
  }
  return text;
}
