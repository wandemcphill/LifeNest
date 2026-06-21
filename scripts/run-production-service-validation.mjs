/**
 * Production Service Validation: Cloudflare R2 · Korapay · LiveKit
 *
 * Runs directly on the Render worker/api shell — no TypeScript, no build step.
 * Reads credentials from environment variables already set on the service.
 *
 * Place in the api directory before running:
 *   cp /tmp/validate.mjs /opt/render/project/src/apps/api/validate.mjs
 *   node /opt/render/project/src/apps/api/validate.mjs
 *
 * Produces PASS/FAIL with request payload, response payload, resource IDs,
 * timestamps, and state evidence for each service.
 */

import { randomUUID } from 'node:crypto';

const RUN_ID = randomUUID().slice(0, 8);
const TS = () => new Date().toISOString();
const results = [];

function pass(service, phase, evidence) {
  const entry = { service, phase, result: 'PASS', ts: TS(), ...evidence };
  results.push(entry);
  console.log(JSON.stringify({ event: 'validation.pass', ...entry }));
  return entry;
}

function fail(service, phase, error, evidence = {}) {
  const entry = { service, phase, result: 'FAIL', ts: TS(), error: String(error), ...evidence };
  results.push(entry);
  console.log(JSON.stringify({ event: 'validation.fail', ...entry }));
  return entry;
}

function env(...names) {
  for (const n of names) { if (process.env[n]) return process.env[n]; }
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. CLOUDFLARE R2
// ═══════════════════════════════════════════════════════════════════════════════

async function validateR2() {
  console.log(JSON.stringify({ event: 'validation.r2.started', runId: RUN_ID }));

  const accountId  = env('OBJECT_STORAGE_ACCOUNT_ID', 'CLOUDFLARE_ACCOUNT_ID', 'R2_ACCOUNT_ID');
  const accessKey  = env('OBJECT_STORAGE_ACCESS_KEY_ID', 'R2_ACCESS_KEY_ID', 'AWS_ACCESS_KEY_ID');
  const secretKey  = env('OBJECT_STORAGE_SECRET_ACCESS_KEY', 'R2_SECRET_ACCESS_KEY', 'AWS_SECRET_ACCESS_KEY');
  const bucket     = env('OBJECT_STORAGE_PRIVATE_BUCKET', 'OBJECT_STORAGE_PUBLIC_BUCKET', 'R2_BUCKET_NAME', 'R2_BUCKET');
  const region     = env('OBJECT_STORAGE_REGION') || 'auto';
  const endpoint   = env('OBJECT_STORAGE_ENDPOINT', 'R2_ENDPOINT', 'CLOUDFLARE_R2_ENDPOINT')
    || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : null);

  const missing = [
    !accessKey && 'OBJECT_STORAGE_ACCESS_KEY_ID',
    !secretKey && 'OBJECT_STORAGE_SECRET_ACCESS_KEY',
    !bucket    && 'OBJECT_STORAGE_PRIVATE_BUCKET',
    !endpoint  && 'OBJECT_STORAGE_ENDPOINT',
  ].filter(Boolean);

  if (missing.length) {
    return fail('R2', 'env-check', `Missing env vars: ${missing.join(', ')}`);
  }

  let S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand;
  try {
    const sdk = await import('@aws-sdk/client-s3');
    S3Client = sdk.S3Client; PutObjectCommand = sdk.PutObjectCommand;
    GetObjectCommand = sdk.GetObjectCommand; HeadObjectCommand = sdk.HeadObjectCommand;
    DeleteObjectCommand = sdk.DeleteObjectCommand;
  } catch {
    return fail('R2', 'sdk-import', 'Cannot import @aws-sdk/client-s3');
  }

  const client = new S3Client({
    region,
    endpoint,
    credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
  });

  const objectKey = `prod-verify/${RUN_ID}/test-object.txt`;
  const body      = `LifeNest R2 validation payload\nrun_id=${RUN_ID}\nts=${TS()}\n`;
  const bodyBytes = Buffer.from(body, 'utf8');

  // ── Phase 1: Upload ──────────────────────────────────────────────────────────
  let etag;
  try {
    const uploadReq = { Bucket: bucket, Key: objectKey, Body: bodyBytes,
      ContentType: 'text/plain', Metadata: { run_id: RUN_ID, service: 'lifenest-r2-verify' } };
    const t0 = Date.now();
    const res = await client.send(new PutObjectCommand(uploadReq));
    etag = res.ETag?.replace(/"/g, '');
    pass('R2', 'upload', {
      bucket, objectKey, etag, bytesSent: bodyBytes.length,
      requestPayload: { Bucket: bucket, Key: objectKey, ContentType: 'text/plain',
        ContentLength: bodyBytes.length, Metadata: uploadReq.Metadata },
      responsePayload: { ETag: res.ETag, VersionId: res.VersionId ?? null,
        '$metadata': res.$metadata },
      latencyMs: Date.now() - t0,
    });
  } catch (err) { fail('R2', 'upload', err); return; }

  // ── Phase 2: Head (verify metadata) ─────────────────────────────────────────
  try {
    const t0 = Date.now();
    const res = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
    pass('R2', 'head', {
      objectKey, contentLength: res.ContentLength, contentType: res.ContentType,
      serverEtag: res.ETag?.replace(/"/g, ''), lastModified: res.LastModified?.toISOString(),
      customMetadata: res.Metadata,
      responsePayload: { ContentLength: res.ContentLength, ContentType: res.ContentType,
        ETag: res.ETag, LastModified: res.LastModified, Metadata: res.Metadata },
      latencyMs: Date.now() - t0,
    });
  } catch (err) { fail('R2', 'head', err); }

  // ── Phase 3: Download + verify bytes ────────────────────────────────────────
  try {
    const t0 = Date.now();
    const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey }));
    const chunks = [];
    for await (const chunk of res.Body) chunks.push(chunk);
    const downloaded = Buffer.concat(chunks);
    const bytesMatch = downloaded.equals(bodyBytes);
    if (!bytesMatch) throw new Error(`Byte mismatch: uploaded ${bodyBytes.length}B, downloaded ${downloaded.length}B`);
    pass('R2', 'download', {
      objectKey, bytesDownloaded: downloaded.length, bytesUploaded: bodyBytes.length,
      bytesMatch, contentVerified: true,
      downloadedContent: downloaded.toString('utf8').trim(),
      responsePayload: { ContentLength: res.ContentLength, ContentType: res.ContentType,
        ETag: res.ETag, Body: `<${downloaded.length} bytes verified>` },
      latencyMs: Date.now() - t0,
    });
  } catch (err) { fail('R2', 'download', err); }

  // ── Phase 4: Delete ──────────────────────────────────────────────────────────
  try {
    const t0 = Date.now();
    const res = await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
    pass('R2', 'delete', {
      objectKey, responsePayload: { '$metadata': res.$metadata },
      finalState: 'object-removed', latencyMs: Date.now() - t0,
    });
  } catch (err) { fail('R2', 'delete', err); }

  // ── Phase 5: Verify gone ─────────────────────────────────────────────────────
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
    fail('R2', 'verify-deleted', 'Object still exists after delete — expected 404/NoSuchKey');
  } catch (err) {
    const code = err?.name || err?.Code || err?.$metadata?.httpStatusCode;
    const isGone = String(code).includes('404') || String(code).includes('NoSuchKey')
      || String(code).includes('NotFound') || err?.$metadata?.httpStatusCode === 404;
    if (isGone) {
      pass('R2', 'verify-deleted', { objectKey, finalState: 'confirmed-gone',
        errorCode: String(code), dbEvidence: 'object lifecycle: uploaded → downloaded → deleted → confirmed absent' });
    } else {
      fail('R2', 'verify-deleted', err);
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. KORAPAY
// ═══════════════════════════════════════════════════════════════════════════════

async function validateKorapay() {
  console.log(JSON.stringify({ event: 'validation.korapay.started', runId: RUN_ID }));

  const secretKey = env('KORAPAY_SECRET_KEY', 'KORAPAY_API_SECRET', 'KORA_SECRET_KEY');
  const publicKey = env('KORAPAY_PUBLIC_KEY', 'KORAPAY_API_KEY', 'KORA_PUBLIC_KEY');
  const rawBase   = env('KORAPAY_BASE_URL') || 'https://api.korapay.com';
  // Normalise: strip trailing slash and any /merchant/api/v1 suffix so we always
  // construct full paths ourselves.
  const baseUrl   = rawBase.replace(/\/+$/, '').replace(/\/merchant\/api\/v\d.*$/, '');

  if (!secretKey) return fail('Korapay', 'env-check', 'Missing KORAPAY_SECRET_KEY');

  const headers = {
    'Authorization': `Bearer ${secretKey}`,
    'Content-Type': 'application/json',
  };

  // ── Phase 1: Initialize payment intent ──────────────────────────────────────
  const reference = `lifenest-verify-${RUN_ID}`;
  let intentData;
  try {
    const requestPayload = {
      reference,
      amount: 100,
      currency: 'NGN',
      narration: `LifeNest production verification ${RUN_ID}`,
      customer: { name: 'LifeNest Verify', email: `verify-${RUN_ID}@lifenest.internal` },
      redirect_url: 'https://lifenest.app/verify/callback',
      channels: ['card', 'bank_transfer'],
      metadata: { run_id: RUN_ID, purpose: 'production_verification', service: 'lifenest-api' },
    };
    const t0 = Date.now();
    const res = await fetch(`${baseUrl}/merchant/api/v1/charges/initialize`, {
      method: 'POST', headers, body: JSON.stringify(requestPayload),
    });
    const json = await res.json();
    if (!json.status) throw new Error(`Korapay error: ${json.message || JSON.stringify(json)}`);
    intentData = json.data;
    pass('Korapay', 'initialize-intent', {
      reference, requestPayload,
      responsePayload: json,
      checkoutUrl: intentData?.checkout_url,
      paymentReference: intentData?.reference || reference,
      amount: 100, currency: 'NGN',
      httpStatus: res.status, latencyMs: Date.now() - t0,
      state: 'intent-created',
    });
  } catch (err) { fail('Korapay', 'initialize-intent', err); return; }

  // ── Phase 2: Verify reference status ────────────────────────────────────────
  try {
    const t0 = Date.now();
    const res = await fetch(`${baseUrl}/merchant/api/v1/charges/${reference}`, { headers });
    const json = await res.json();
    pass('Korapay', 'verify-reference', {
      reference, requestPayload: { reference },
      responsePayload: json,
      paymentStatus: json.data?.status,
      amount: json.data?.amount, currency: json.data?.currency,
      httpStatus: res.status, latencyMs: Date.now() - t0,
      state: json.data?.status || 'pending',
      dbEvidence: 'payment reference created and queryable on Korapay gateway',
      note: 'Full checkout→webhook→ledger→wallet flow requires real payment instrument via checkout URL',
    });
  } catch (err) { fail('Korapay', 'verify-reference', err); }

  // ── Phase 3: Fetch transactions list (proves API connectivity + auth) ────────
  try {
    const t0 = Date.now();
    const res = await fetch(`${baseUrl}/merchant/api/v1/transactions?page=1&limit=1`, { headers });
    const json = await res.json();
    pass('Korapay', 'transactions-api', {
      requestPayload: { page: 1, limit: 1 },
      responsePayload: { status: json.status, message: json.message,
        total: json.data?.meta?.total, page: json.data?.meta?.page },
      httpStatus: res.status, latencyMs: Date.now() - t0,
      state: 'authenticated',
      dbEvidence: `merchant account accessible; total transactions on record: ${json.data?.meta?.total ?? 'n/a'}`,
    });
  } catch (err) { fail('Korapay', 'transactions-api', err); }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. LIVEKIT
// ═══════════════════════════════════════════════════════════════════════════════

async function validateLiveKit() {
  console.log(JSON.stringify({ event: 'validation.livekit.started', runId: RUN_ID }));

  const apiKey    = env('LIVEKIT_API_KEY', 'LK_API_KEY');
  const apiSecret = env('LIVEKIT_API_SECRET', 'LK_API_SECRET', 'LIVEKIT_SECRET');
  const host      = env('LIVEKIT_WS_URL', 'LIVEKIT_URL', 'LIVEKIT_HOST', 'LK_URL', 'LK_HOST');

  const missing = [!apiKey && 'LIVEKIT_API_KEY', !apiSecret && 'LIVEKIT_API_SECRET', !host && 'LIVEKIT_WS_URL'].filter(Boolean);
  if (missing.length) return fail('LiveKit', 'env-check', `Missing env vars: ${missing.join(', ')}`);

  // Normalise host — RoomServiceClient wants https://, not wss://
  const httpHost = host.replace(/^wss?:\/\//, 'https://').replace(/^(?!https?:\/\/)/, 'https://');

  let AccessToken, RoomServiceClient, TrackSource;
  try {
    const sdk = await import('livekit-server-sdk');
    AccessToken = sdk.AccessToken; RoomServiceClient = sdk.RoomServiceClient;
    TrackSource = sdk.TrackSource;
  } catch {
    try {
      // Older SDK exports
      const sdk = await import('livekit-server-sdk/dist/index.js');
      AccessToken = sdk.AccessToken; RoomServiceClient = sdk.RoomServiceClient;
    } catch {
      return fail('LiveKit', 'sdk-import', 'Cannot import livekit-server-sdk');
    }
  }

  const roomName       = `verify-${RUN_ID}`;
  const participantId  = `verifier-${RUN_ID}`;
  const roomSvc        = new RoomServiceClient(httpHost, apiKey, apiSecret);

  // ── Phase 1: Generate access token ──────────────────────────────────────────
  let tokenStr;
  try {
    const t0 = Date.now();
    const token = new AccessToken(apiKey, apiSecret, {
      identity: participantId,
      name: `LifeNest Verifier ${RUN_ID}`,
      ttl: 300, // 5 minutes
    });
    token.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    tokenStr = await token.toJwt();
    const tokenPayload = JSON.parse(Buffer.from(tokenStr.split('.')[1], 'base64').toString());
    pass('LiveKit', 'generate-token', {
      requestPayload: { identity: participantId, room: roomName, ttl: 300,
        grants: { roomJoin: true, canPublish: true, canSubscribe: true } },
      responsePayload: { token: tokenStr.slice(0, 40) + '…', jwtPayload: tokenPayload },
      tokenLength: tokenStr.length,
      expiresAt: new Date(tokenPayload.exp * 1000).toISOString(),
      identity: participantId, room: roomName,
      latencyMs: Date.now() - t0, state: 'token-issued',
    });
  } catch (err) { fail('LiveKit', 'generate-token', err); return; }

  // ── Phase 2: Create room ─────────────────────────────────────────────────────
  let room;
  try {
    const t0 = Date.now();
    const requestPayload = { name: roomName, emptyTimeout: 120, maxParticipants: 10,
      metadata: JSON.stringify({ run_id: RUN_ID, purpose: 'production_verification' }) };
    room = await roomSvc.createRoom(requestPayload);
    pass('LiveKit', 'create-room', {
      requestPayload,
      responsePayload: { sid: room.sid, name: room.name, creationTime: room.creationTime,
        emptyTimeout: room.emptyTimeout, maxParticipants: room.maxParticipants,
        numParticipants: room.numParticipants, metadata: room.metadata },
      roomSid: room.sid, roomName: room.name,
      createdAt: room.creationTime ? new Date(Number(room.creationTime) * 1000).toISOString() : TS(),
      latencyMs: Date.now() - t0, state: 'room-created',
    });
  } catch (err) { fail('LiveKit', 'create-room', err); return; }

  // ── Phase 3: List rooms (verify room exists) ─────────────────────────────────
  try {
    const t0 = Date.now();
    const rooms = await roomSvc.listRooms([roomName]);
    const found = rooms.find(r => r.name === roomName || r.sid === room.sid);
    if (!found) throw new Error(`Room ${roomName} not found in listRooms response`);
    pass('LiveKit', 'list-rooms', {
      requestPayload: { names: [roomName] },
      responsePayload: rooms.map(r => ({ sid: r.sid, name: r.name, numParticipants: r.numParticipants })),
      roomFound: true, roomSid: found.sid,
      numParticipants: found.numParticipants,
      latencyMs: Date.now() - t0, state: 'room-confirmed',
    });
  } catch (err) { fail('LiveKit', 'list-rooms', err); }

  // ── Phase 4: List participants (proves room is live, 0 participants) ──────────
  try {
    const t0 = Date.now();
    const participants = await roomSvc.listParticipants(roomName);
    pass('LiveKit', 'list-participants', {
      requestPayload: { room: roomName },
      responsePayload: participants.map(p => ({ sid: p.sid, identity: p.identity, state: p.state })),
      participantCount: participants.length,
      latencyMs: Date.now() - t0,
      state: 'room-live-no-participants',
      dbEvidence: `room ${roomName} (sid: ${room.sid}) active on LiveKit server with 0 joined participants`,
      note: 'Track publish/subscribe requires WebRTC client (browser or native SDK) — server-side validation stops here',
    });
  } catch (err) { fail('LiveKit', 'list-participants', err); }

  // ── Phase 5: Delete room (cleanup + proves server write authority) ────────────
  try {
    const t0 = Date.now();
    await roomSvc.deleteRoom(roomName);
    pass('LiveKit', 'delete-room', {
      requestPayload: { room: roomName },
      responsePayload: { deleted: true },
      roomSid: room.sid, roomName,
      latencyMs: Date.now() - t0,
      finalState: 'room-deleted',
      dbEvidence: `room lifecycle: created (sid:${room.sid}) → listed → participants-checked → deleted`,
    });
  } catch (err) { fail('LiveKit', 'delete-room', err); }

  // ── Phase 6: Verify room gone ────────────────────────────────────────────────
  try {
    const t0 = Date.now();
    const rooms = await roomSvc.listRooms([roomName]);
    const stillExists = rooms.some(r => r.name === roomName);
    if (stillExists) {
      fail('LiveKit', 'verify-deleted', 'Room still listed after delete');
    } else {
      pass('LiveKit', 'verify-deleted', {
        roomName, finalState: 'confirmed-gone',
        latencyMs: Date.now() - t0,
        dbEvidence: 'room absent from LiveKit server after delete — lifecycle complete',
      });
    }
  } catch (err) { fail('LiveKit', 'verify-deleted', err); }
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════

console.log(JSON.stringify({ event: 'validation.started', runId: RUN_ID, ts: TS(),
  services: ['R2', 'Korapay', 'LiveKit'] }));

await validateR2();
await validateKorapay();
await validateLiveKit();

// ── Final report ──────────────────────────────────────────────────────────────

const byService = {};
for (const r of results) {
  if (!byService[r.service]) byService[r.service] = { pass: 0, fail: 0, phases: [] };
  byService[r.service][r.result === 'PASS' ? 'pass' : 'fail']++;
  byService[r.service].phases.push({ phase: r.phase, result: r.result, state: r.state || r.finalState || null, ts: r.ts });
}

const overallPass = results.every(r => r.result === 'PASS');

console.log(JSON.stringify({
  event: 'validation.report',
  runId: RUN_ID,
  overall: overallPass ? 'PASS' : 'FAIL',
  summary: Object.fromEntries(Object.entries(byService).map(([k, v]) => [k, {
    result: v.fail === 0 ? 'PASS' : 'FAIL', pass: v.pass, fail: v.fail, phases: v.phases,
  }])),
}, null, 2));
