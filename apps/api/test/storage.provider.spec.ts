import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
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

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }

  return originalLoad(request, parent, isMain);
};

const { StorageService } = require('../src/modules/storage/storage.service') as typeof import(
  '../src/modules/storage/storage.service'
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

      const download = await storage.getDownloadUrl({
        assetId: completed.asset.id,
        ownerId: 'user-1',
      });
      assert.equal(download.download.method, 'GET');
      assert.match(download.download.url, /\/api\/storage\/local\/download\//);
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

test('sensitive storage assets stay private when a client asks for public visibility', async () => {
  const storage = new StorageService();
  const issued = storage.requestUploadUrl({
    assetType: 'consultation_attachment',
    ownerId: 'user-1',
    sha256: 'private-sha',
    mimeType: 'application/pdf',
    filename: 'note.pdf',
    sizeBytes: 12,
    visibility: 'public',
  });

  assert.equal(issued.asset.visibility, 'private');

  const avatar = storage.requestUploadUrl({
    assetType: 'avatar',
    ownerId: 'user-1',
    sha256: 'avatar-sha',
    mimeType: 'image/png',
    filename: 'avatar.png',
    sizeBytes: 12,
    visibility: 'public',
  });
  assert.equal(avatar.asset.visibility, 'public');

  await assert.rejects(
    () => storage.getDownloadUrl({ assetId: issued.asset.id }),
    /owner mismatch/,
  );
  await assert.rejects(
    () => storage.getDownloadUrl({ assetId: issued.asset.id, ownerId: 'someone-else' }),
    /owner mismatch/,
  );
});
