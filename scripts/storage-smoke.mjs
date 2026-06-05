import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { Module } from 'node:module';
import { delimiter, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(root, 'apps/api');
const outDir = resolve(root, '.tmp/storage-smoke');
const apiNodeModules = resolve(apiDir, 'node_modules');

function log(status, message) {
  console.log(`${status} ${message}`);
}

function fail(message, error) {
  console.error(`FAIL ${message}`);
  if (error) {
    console.error(error instanceof Error ? error.stack || error.message : error);
  }
  process.exit(1);
}

function findTypeScriptCli() {
  for (const base of [apiDir, root]) {
    const cliPath = resolve(base, 'node_modules/typescript/bin/tsc');
    const implementationPath = resolve(base, 'node_modules/typescript/lib/tsc.js');
    if (existsSync(cliPath) && existsSync(implementationPath)) {
      return cliPath;
    }
  }
  return undefined;
}

function compileStorageModule() {
  const tscPath = findTypeScriptCli();
  if (!tscPath) {
    fail('TypeScript CLI is unavailable for storage smoke compilation.');
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const result = spawnSync(
    process.execPath,
    [
      tscPath,
      '--pretty',
      'false',
      '--target',
      'ES2022',
      '--module',
      'CommonJS',
      '--moduleResolution',
      'Node',
      '--experimentalDecorators',
      'true',
      '--emitDecoratorMetadata',
      'true',
      '--esModuleInterop',
      'true',
      '--skipLibCheck',
      'true',
      '--types',
      'node',
      '--rootDir',
      resolve(apiDir, 'src'),
      '--outDir',
      outDir,
      resolve(apiDir, 'src/modules/storage/storage.service.ts'),
      resolve(apiDir, 'src/modules/storage/storage.providers.ts'),
    ],
    {
      cwd: root,
      stdio: 'inherit',
    },
  );

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function addRuntimeNodePath(path) {
  const current = process.env.NODE_PATH
    ? process.env.NODE_PATH.split(delimiter)
    : [];
  if (!current.includes(path)) {
    process.env.NODE_PATH = [path, ...current].filter(Boolean).join(delimiter);
    Module._initPaths();
  }
}

function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function tokenFromSignedUrl(url) {
  return new URL(url).pathname.split('/').filter(Boolean).pop();
}

async function expectReject(label, fn) {
  try {
    await fn();
  } catch {
    log('PASS', label);
    return;
  }
  fail(`${label} did not reject`);
}

async function main() {
  compileStorageModule();
  const storageRoot = mkdtempSync(resolve(tmpdir(), 'lifenest-storage-smoke-'));
  const previousEnv = { ...process.env };
  process.env.STORAGE_PROVIDER = 'local';
  process.env.OBJECT_STORAGE_PROVIDER = 'local';
  process.env.STORAGE_LOCAL_ROOT = storageRoot;
  process.env.STORAGE_LOCAL_BASE_URL = 'http://localhost:3000/api/storage/local';
  process.env.STORAGE_LOCAL_SIGNING_SECRET = 'storage-smoke-local-secret';
  process.env.OBJECT_STORAGE_PRIVATE_BUCKET = 'storage-smoke-private';
  process.env.OBJECT_STORAGE_PUBLIC_BUCKET = 'storage-smoke-public';
  process.env.MEDIA_MAX_UPLOAD_BYTES = '64';
  process.env.MEDIA_MAX_DURATION_SECONDS = '5';
  process.env.MEDIA_ALLOWED_MIME_TYPES = 'application/pdf,image/png,video/mp4';
  process.env.SCAN_PROVIDER = 'noop';
  process.env.STORAGE_SCAN_QUEUE_ENABLED = 'false';
  process.env.STORAGE_SCAN_WORKER_ENABLED = 'false';

  try {
    addRuntimeNodePath(apiNodeModules);
    const compiled = resolve(outDir, 'modules/storage/storage.service.js');
    const { StorageService } = await import(pathToFileURL(compiled).href);
    const storage = new StorageService();
    const ownerId = 'storage-smoke-owner';
    const bytes = Buffer.from('storage-smoke-pdf');
    const sha256 = sha256Hex(bytes);

    const issued = storage.requestUploadUrl({
      assetType: 'consultation_attachment',
      ownerId,
      sha256,
      mimeType: 'application/pdf',
      filename: 'smoke.pdf',
      sizeBytes: bytes.length,
    });
    assert.equal(issued.upload.method, 'PUT');
    log('PASS', 'signed upload URL issued');

    await storage.writeLocalObject(tokenFromSignedUrl(issued.upload.url), bytes);
    log('PASS', 'direct local PUT wrote object bytes');

    const completed = await storage.completeUpload({
      assetId: issued.asset.id,
      ownerId,
      sizeBytes: bytes.length,
    });
    assert.equal(completed.asset.status, 'uploaded');
    assert.equal(completed.asset.scanStatus, 'passed');
    assert.equal(completed.asset.metadata.providerVerification.exists, true);
    log('PASS', 'completion verified provider object with HEAD metadata');

    const head = await storage.verifyObject({ assetId: completed.asset.id });
    assert.equal(head.exists, true);
    assert.equal(head.sizeBytes, bytes.length);
    log('PASS', 'provider object verification returned expected size');

    const download = await storage.getDownloadUrl({
      assetId: completed.asset.id,
      ownerId,
    });
    const downloaded = await storage.readLocalObject(
      tokenFromSignedUrl(download.download.url),
    );
    assert.deepEqual(downloaded.bytes, bytes);
    log('PASS', 'signed download returned original bytes');

    await expectReject('private asset access denied for another owner', () =>
      storage.getDownloadUrl({
        assetId: completed.asset.id,
        ownerId: 'storage-smoke-intruder',
      }),
    );

    const mismatchIssued = storage.requestUploadUrl({
      assetType: 'credential_document',
      ownerId,
      sha256: sha256Hex(Buffer.from('mismatch')),
      mimeType: 'application/pdf',
      filename: 'mismatch.pdf',
      sizeBytes: 8,
    });
    await storage.writeLocalObject(
      tokenFromSignedUrl(mismatchIssued.upload.url),
      Buffer.from('mismatch'),
    );
    await expectReject('completion rejects size mismatch and cleans object', () =>
      storage.completeUpload({
        assetId: mismatchIssued.asset.id,
        ownerId,
        sizeBytes: 9,
      }),
    );
    const cleaned = await storage.verifyObject({ assetId: mismatchIssued.asset.id });
    assert.equal(cleaned.exists, false);
    log('PASS', 'mismatched object was deleted after failed verification');

    const quarantined = await storage.quarantineAsset({
      assetId: completed.asset.id,
      ownerId,
      reason: 'storage_smoke_quarantine',
    });
    assert.equal(quarantined.asset.status, 'quarantined');
    await expectReject('quarantined asset download denied', () =>
      storage.getDownloadUrl({
        assetId: completed.asset.id,
        ownerId,
      }),
    );

    const deleted = await storage.deleteAsset({
      assetId: completed.asset.id,
      ownerId,
      reason: 'storage_smoke_delete',
    });
    assert.equal(deleted.asset.status, 'deleted');
    const afterDelete = await storage.verifyObject({ assetId: completed.asset.id });
    assert.equal(afterDelete.exists, false);
    log('PASS', 'delete lifecycle removed provider object');

    await expectReject('large media request rejected', () =>
      storage.requestUploadUrl({
        assetType: 'room_recording',
        ownerId,
        sha256: sha256Hex(Buffer.alloc(65)),
        mimeType: 'video/mp4',
        filename: 'large.mp4',
        sizeBytes: 65,
        durationSeconds: 1,
      }),
    );
    await expectReject('long media duration rejected', () =>
      storage.requestUploadUrl({
        assetType: 'room_recording',
        ownerId,
        sha256: sha256Hex(Buffer.from('short')),
        mimeType: 'video/mp4',
        filename: 'long.mp4',
        sizeBytes: 5,
        durationSeconds: 6,
      }),
    );

    log('PASS', 'storage smoke completed');
  } catch (error) {
    fail('storage smoke failed', error);
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in previousEnv)) {
        delete process.env[key];
      }
    }
    for (const [key, value] of Object.entries(previousEnv)) {
      process.env[key] = value;
    }
    rmSync(storageRoot, { recursive: true, force: true });
  }
}

await main();
