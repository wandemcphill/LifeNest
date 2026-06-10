import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Module = require('node:module');
import test from 'node:test';

class TestBadRequestException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
    this.name = 'BadRequestException';
  }
}

class TestNotFoundException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
    this.name = 'NotFoundException';
  }
}

class TestServiceUnavailableException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
    this.name = 'ServiceUnavailableException';
  }
}

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  BadRequestException: TestBadRequestException,
  Injectable: () => () => undefined,
  NotFoundException: TestNotFoundException,
  Optional: () => () => undefined,
  ServiceUnavailableException: TestServiceUnavailableException,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }

  return originalLoad(request, parent, isMain);
};

const { StorageService } = require('../src/modules/storage/storage.service') as typeof import(
  '../src/modules/storage/storage.service'
);
const { R2StorageProvider } = require('../src/modules/storage/storage.providers') as typeof import(
  '../src/modules/storage/storage.providers'
);

test('storage provider flow supports required production asset types with local direct upload', async () => {
  const root = mkdtempSync(join(tmpdir(), 'lifenest-storage-'));
  const previousEnv = {
    STORAGE_PROVIDER: process.env.STORAGE_PROVIDER,
    STORAGE_LOCAL_ROOT: process.env.STORAGE_LOCAL_ROOT,
    STORAGE_LOCAL_BASE_URL: process.env.STORAGE_LOCAL_BASE_URL,
    STORAGE_LOCAL_SIGNING_SECRET: process.env.STORAGE_LOCAL_SIGNING_SECRET,
  };
  process.env.STORAGE_PROVIDER = 'local';
  process.env.STORAGE_LOCAL_ROOT = root;
  process.env.STORAGE_LOCAL_BASE_URL = 'http://localhost:3000/api/storage/local';
  process.env.STORAGE_LOCAL_SIGNING_SECRET = 'test-storage-secret';

  try {
    const storage = new StorageService();
    assert.deepEqual(storage.providerInterface(), {
      provider: 'local',
      status: 'configured',
      signing: 'local_hmac',
      writesObjects: true,
      endpoint: 'http://localhost:3000/api/storage/local',
      root,
    });

    const cases = [
      ['avatar', 'image/png', 'avatar.png'],
      ['consultation_attachment', 'application/pdf', 'consultation.pdf'],
      ['credential_document', 'application/pdf', 'credential.pdf'],
      ['chat_attachment', 'image/jpeg', 'chat.jpg'],
      ['nestreel_video', 'video/mp4', 'reel.mp4'],
      ['nestreel_thumbnail', 'image/png', 'thumb.png'],
      ['room_recording', 'video/mp4', 'room.mp4'],
    ] as const;

    for (const [assetType, mimeType, filename] of cases) {
      const issued = storage.requestUploadUrl({
        assetType,
        ownerId: 'user-1',
        sha256: `${assetType}-sha256`,
        mimeType,
        filename,
        sizeBytes: 12,
      });

      assert.equal(issued.upload.provider, 'local');
      assert.equal(issued.upload.method, 'PUT');
      assert.match(issued.upload.url, /\/api\/storage\/local\/upload\//);
      assert.equal(issued.providerInterface.writesObjects, true);

      const token = issued.upload.url.split('/').pop();
      assert.ok(token);
      await storage.writeLocalObject(token, Buffer.from('hello-storage'));

      const completed = await storage.completeUpload({
        assetId: issued.asset.id,
        ownerId: 'user-1',
        sizeBytes: 13,
      });
      assert.equal(completed.asset.status, 'uploaded');
      assert.equal(completed.asset.assetType, assetType);

      if (completed.asset.visibility === 'public') {
        await assert.rejects(
          async () =>
            storage.getDownloadUrl({
              assetId: completed.asset.id,
              ownerId: 'user-1',
            }),
          /ready|playback/i,
        );
      } else {
        const download = await storage.getDownloadUrl({
          assetId: completed.asset.id,
          ownerId: 'user-1',
        });
        assert.equal(download.download.method, 'GET');
        assert.match(download.download.url, /\/api\/storage\/local\/download\//);
      }
    }
  } finally {
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    rmSync(root, { recursive: true, force: true });
  }
});

test('s3-compatible providers execute signed object write, read, and delete requests', async () => {
  const calls: Array<{ url: string; init: any }> = [];
  const originalFetch = (globalThis as any).fetch;
  (globalThis as any).fetch = async (url: URL, init: any = {}) => {
    calls.push({ url: url.toString(), init });
    const bytes = Buffer.from('provider-read-body');
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'content-type' ? 'application/json' : null,
      },
      arrayBuffer: async () =>
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      text: async () => '',
    };
  };

  try {
    const provider = new R2StorageProvider({
      endpoint: 'https://r2.example.test',
      region: 'auto',
      accessKeyId: 'test-access-key',
      secretAccessKey: 'test-secret-key',
    });

    const written = await provider.writeObjectBytes(
      'lifenest-public',
      'media/reel/manifest.json',
      Buffer.from('manifest'),
      { contentType: 'application/json', sha256: 'manifest-sha256' },
    );
    assert.equal(written.sizeBytes, 8);
    assert.equal(written.deleted, false);

    const read = await provider.readObjectBytes(
      'lifenest-public',
      'media/reel/manifest.json',
    );
    assert.equal(read.contentType, 'application/json');
    assert.equal(read.bytes.toString('utf8'), 'provider-read-body');

    const deleted = await provider.deleteObject(
      'lifenest-public',
      'media/reel/manifest.json',
    );
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.tombstone, false);

    assert.deepEqual(
      calls.map((call) => call.init.method),
      ['PUT', 'GET', 'DELETE'],
    );
    assert.match(calls[0].url, /^https:\/\/r2\.example\.test\/lifenest-public\/media\/reel\/manifest\.json$/);
    for (const call of calls) {
      assert.match(call.init.headers.authorization, /^AWS4-HMAC-SHA256 Credential=test-access-key\//);
      assert.ok(call.init.headers['x-amz-date']);
      assert.ok(call.init.headers['x-amz-content-sha256']);
    }
    assert.equal(calls[0].init.headers['content-type'], 'application/json');
    assert.equal(calls[0].init.headers['x-amz-checksum-sha256'], 'manifest-sha256');
  } finally {
    (globalThis as any).fetch = originalFetch;
  }
});

test('storage download policy blocks unknown, quarantined, deleted, and unready public assets', async () => {
  const root = mkdtempSync(join(tmpdir(), 'lifenest-storage-policy-'));
  const previousEnv = {
    STORAGE_PROVIDER: process.env.STORAGE_PROVIDER,
    STORAGE_LOCAL_ROOT: process.env.STORAGE_LOCAL_ROOT,
    STORAGE_LOCAL_BASE_URL: process.env.STORAGE_LOCAL_BASE_URL,
    STORAGE_LOCAL_SIGNING_SECRET: process.env.STORAGE_LOCAL_SIGNING_SECRET,
  };
  process.env.STORAGE_PROVIDER = 'local';
  process.env.STORAGE_LOCAL_ROOT = root;
  process.env.STORAGE_LOCAL_BASE_URL = 'http://localhost:3000/api/storage/local';
  process.env.STORAGE_LOCAL_SIGNING_SECRET = 'test-storage-secret';

  try {
    const storage = new StorageService();

    await assert.rejects(
      async () =>
        storage.getDownloadUrl({
          bucket: 'lifenest-public',
          objectKey: 'media/public/missing.mp4',
          visibility: 'public',
        }),
      TestNotFoundException,
    );

    const issued = storage.requestUploadUrl({
      assetType: 'nestreel_thumbnail',
      ownerId: 'creator-1',
      sha256: 'public-thumb-sha256',
      mimeType: 'image/png',
      filename: 'thumb.png',
      sizeBytes: 12,
      visibility: 'public',
    });
    const token = issued.upload.url.split('/').pop();
    assert.ok(token);
    await storage.writeLocalObject(token, Buffer.from('thumbnail-bytes'));

    const completed = await storage.completeUpload({
      assetId: issued.asset.id,
      ownerId: 'creator-1',
      sizeBytes: 15,
    });

    await assert.rejects(
      async () =>
        storage.getDownloadUrl({
          assetId: completed.asset.id,
          ownerId: 'creator-1',
        }),
      /not ready|playback/i,
    );

    const ready = await (storage as any).persistAsset({
      ...completed.asset,
      status: 'ready',
      scanStatus: 'passed',
      moderationStatus: 'approved',
      updatedAt: new Date().toISOString(),
    });
    const readyDownload = await storage.getDownloadUrl({
      assetId: ready.id,
      ownerId: 'creator-1',
    });
    assert.equal(readyDownload.download.method, 'GET');

    for (const blocked of [
      { status: 'quarantined', scanStatus: 'quarantined', moderationStatus: 'approved' },
      { status: 'deleted', scanStatus: 'passed', moderationStatus: 'approved' },
      { status: 'ready', scanStatus: 'failed', moderationStatus: 'approved' },
      { status: 'ready', scanStatus: 'passed', moderationStatus: 'rejected' },
    ]) {
      const blockedAsset = await (storage as any).persistAsset({
        ...ready,
        ...blocked,
        updatedAt: new Date().toISOString(),
      });
      await assert.rejects(
        async () =>
          storage.getDownloadUrl({
            assetId: blockedAsset.id,
            ownerId: 'creator-1',
          }),
        /not available|blocks download|not ready|playback/i,
      );
    }
  } finally {
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    rmSync(root, { recursive: true, force: true });
  }
});

test('media pipeline scans, writes renditions, persists manifest, gates playback, and deletes objects', async () => {
  const root = mkdtempSync(join(tmpdir(), 'lifenest-media-pipeline-'));
  const previousEnv = {
    STORAGE_PROVIDER: process.env.STORAGE_PROVIDER,
    STORAGE_LOCAL_ROOT: process.env.STORAGE_LOCAL_ROOT,
    STORAGE_LOCAL_BASE_URL: process.env.STORAGE_LOCAL_BASE_URL,
    STORAGE_LOCAL_SIGNING_SECRET: process.env.STORAGE_LOCAL_SIGNING_SECRET,
  };
  process.env.STORAGE_PROVIDER = 'local';
  process.env.STORAGE_LOCAL_ROOT = root;
  process.env.STORAGE_LOCAL_BASE_URL = 'http://localhost:3000/api/storage/local';
  process.env.STORAGE_LOCAL_SIGNING_SECRET = 'test-storage-secret';

  try {
    const storage = new StorageService();
    const issued = storage.requestUploadUrl({
      assetType: 'nestreel_video',
      ownerId: 'creator-pipeline',
      sha256: 'pipeline-clean-sha256',
      mimeType: 'video/mp4',
      filename: 'reel.mp4',
      sizeBytes: 11,
      visibility: 'public',
    });
    const uploadToken = issued.upload.url.split('/').pop();
    assert.ok(uploadToken);
    await storage.writeLocalObject(uploadToken, Buffer.from('source-video'));

    const completed = await storage.completeUpload({
      assetId: issued.asset.id,
      ownerId: 'creator-pipeline',
      sizeBytes: 12,
    });
    assert.equal(completed.asset.status, 'uploaded');
    assert.equal(completed.asset.metadata?.pipelineStatus, 'object_written');

    await assert.rejects(
      async () =>
        storage.getPlaybackUrl({
          assetId: completed.asset.id,
          ownerId: 'creator-pipeline',
        }),
      /not ready|playback/i,
    );

    const scanned = await storage.runScan({ assetId: completed.asset.id });
    assert.equal(scanned.asset.scanStatus, 'clean');
    assert.equal(scanned.asset.metadata?.pipelineStatus, 'scan_clean');

    const transcoded = await storage.persistTranscodeManifest({
      assetId: scanned.asset.id,
      moderationStatus: 'approved',
    });
    const manifest = transcoded.manifest;
    assert.equal(transcoded.asset.status, 'ready');
    assert.equal(transcoded.asset.metadata?.pipelineStatus, 'ready');
    assert.equal(manifest.persisted, true);
    assert.equal(manifest.objectsWritten, true);
    assert.equal(manifest.publicPlaybackAllowed, true);
    assert.deepEqual(
      manifest.renditions.map((rendition) => rendition.objectWritten),
      [true, true, true],
    );
    assert.equal(
      existsSync(join(root, transcoded.asset.bucket, manifest.manifestObjectKey)),
      true,
    );
    for (const rendition of manifest.renditions) {
      assert.equal(
        existsSync(join(root, transcoded.asset.bucket, rendition.objectKey)),
        true,
      );
    }

    const playback = await storage.getPlaybackUrl({
      assetId: transcoded.asset.id,
      ownerId: 'creator-pipeline',
    });
    assert.equal(playback.playback.method, 'GET');
    const playbackToken = playback.playback.url.split('/').pop();
    assert.ok(playbackToken);

    const deleted = await storage.deleteAsset({
      assetId: transcoded.asset.id,
      reason: 'creator_delete',
    });
    assert.equal(deleted.asset.status, 'deleted');
    assert.equal(deleted.asset.metadata?.pipelineStatus, 'deleted');
    assert.equal(deleted.enforcement.deleted, true);
    assert.equal(deleted.enforcement.tombstone, false);
    assert.equal((deleted.enforcement as any).objects.length, 5);
    assert.deepEqual(
      (deleted.enforcement as any).objects.map((object: any) => object.deleted),
      [true, true, true, true, true],
    );
    assert.equal(
      existsSync(join(root, transcoded.asset.bucket, transcoded.asset.objectKey)),
      false,
    );
    assert.equal(
      existsSync(join(root, transcoded.asset.bucket, manifest.manifestObjectKey)),
      false,
    );
    for (const rendition of manifest.renditions) {
      assert.equal(
        existsSync(join(root, transcoded.asset.bucket, rendition.objectKey)),
        false,
      );
    }

    await assert.rejects(
      async () =>
        storage.getPlaybackUrl({
          assetId: transcoded.asset.id,
          ownerId: 'creator-pipeline',
        }),
      /not available|playback|deleted/i,
    );
    await assert.rejects(
      async () => storage.readLocalObject(playbackToken),
      /not available|ENOENT|no such file/i,
    );
  } finally {
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    rmSync(root, { recursive: true, force: true });
  }
});

test('media scan failure quarantines asset and blocks download', async () => {
  const root = mkdtempSync(join(tmpdir(), 'lifenest-media-quarantine-'));
  const previousEnv = {
    STORAGE_PROVIDER: process.env.STORAGE_PROVIDER,
    STORAGE_LOCAL_ROOT: process.env.STORAGE_LOCAL_ROOT,
    STORAGE_LOCAL_BASE_URL: process.env.STORAGE_LOCAL_BASE_URL,
    STORAGE_LOCAL_SIGNING_SECRET: process.env.STORAGE_LOCAL_SIGNING_SECRET,
  };
  process.env.STORAGE_PROVIDER = 'local';
  process.env.STORAGE_LOCAL_ROOT = root;
  process.env.STORAGE_LOCAL_BASE_URL = 'http://localhost:3000/api/storage/local';
  process.env.STORAGE_LOCAL_SIGNING_SECRET = 'test-storage-secret';

  try {
    const storage = new StorageService();
    const issued = storage.requestUploadUrl({
      assetType: 'nestreel_video',
      ownerId: 'creator-quarantine',
      sha256: 'malware-sha256',
      mimeType: 'video/mp4',
      filename: 'bad.mp4',
      sizeBytes: 11,
      visibility: 'public',
    });
    const uploadToken = issued.upload.url.split('/').pop();
    assert.ok(uploadToken);
    await storage.writeLocalObject(uploadToken, Buffer.from('bad-video'));
    const completed = await storage.completeUpload({
      assetId: issued.asset.id,
      ownerId: 'creator-quarantine',
      sizeBytes: 9,
    });

    const scanned = await storage.runScan({ assetId: completed.asset.id });
    assert.equal(scanned.scan.status, 'failed');
    assert.equal(scanned.asset.status, 'quarantined');
    assert.equal(scanned.asset.scanStatus, 'failed');
    assert.equal(scanned.asset.metadata?.pipelineStatus, 'quarantined');
    assert.equal((scanned as any).quarantine.deleted, true);
    assert.equal(
      existsSync(join(root, completed.asset.bucket, completed.asset.objectKey)),
      false,
    );

    await assert.rejects(
      async () =>
        storage.getDownloadUrl({
          assetId: completed.asset.id,
          ownerId: 'creator-quarantine',
        }),
      /not available|blocks download|playback/i,
    );
  } finally {
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    rmSync(root, { recursive: true, force: true });
  }
});
