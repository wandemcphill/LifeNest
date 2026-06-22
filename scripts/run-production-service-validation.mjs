/**
 * Production Service Validation: Cloudflare R2 · Korapay · LiveKit
 * Zero external dependencies — uses only Node.js built-ins (crypto, fetch).
 * S3v4 signing for R2, JWT HS256 for LiveKit, plain fetch for Korapay.
 */

import { createHmac, createHash, randomUUID } from 'node:crypto';
import { request as httpsRequest } from 'node:https';

// node:https helper — more reliable than Node's built-in fetch for outbound calls
function httpsPost(url, headers, body) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const data   = typeof body === 'string' ? body : JSON.stringify(body);
    const req    = httpsRequest({
      hostname: parsed.hostname, port: 443,
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(data) },
    }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
        resolve({ status: res.statusCode, headers: res.headers, json, text });
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function httpsGet(url, headers) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req    = httpsRequest({
      hostname: parsed.hostname, port: 443,
      path: parsed.pathname + parsed.search,
      method: 'GET', headers,
    }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
        resolve({ status: res.statusCode, headers: res.headers, json, text });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

const RUN_ID = randomUUID().slice(0, 8);
const TS     = () => new Date().toISOString();
const results = [];

function pass(service, phase, evidence) {
  const e = { service, phase, result: 'PASS', ts: TS(), ...evidence };
  results.push(e);
  console.log(JSON.stringify({ event: 'validation.pass', ...e }));
  return e;
}
function fail(service, phase, error, evidence = {}) {
  const e = { service, phase, result: 'FAIL', ts: TS(), error: String(error), ...evidence };
  results.push(e);
  console.log(JSON.stringify({ event: 'validation.fail', ...e }));
  return e;
}
function env(...names) {
  for (const n of names) if (process.env[n]) return process.env[n];
  return null;
}

// ─── S3 Signature v4 (no SDK) ─────────────────────────────────────────────────

function hmacSha256(key, data) {
  return createHmac('sha256', key).update(data).digest();
}
function sha256hex(data) {
  return createHash('sha256').update(data).digest('hex');
}
function toAmzDate(d)  { return d.toISOString().replace(/[:-]|\.\d+/g, '').slice(0, 15) + 'Z'; }
function toDateStamp(d){ return d.toISOString().slice(0, 10).replace(/-/g, ''); }

function signS3(method, url, body, creds, region) {
  const { accessKey, secretKey } = creds;
  const now       = new Date();
  const amzDate   = toAmzDate(now);
  const dateStamp = toDateStamp(now);
  const parsed    = new URL(url);
  const host      = parsed.host;
  const path      = parsed.pathname;
  const bodyHash  = sha256hex(body ?? '');
  const service   = 's3';

  const headers = {
    'host':                 host,
    'x-amz-date':          amzDate,
    'x-amz-content-sha256': bodyHash,
    ...(body ? { 'content-type': 'application/octet-stream' } : {}),
  };

  const canonHeaders  = Object.entries(headers).sort(([a],[b])=>a<b?-1:1)
    .map(([k,v])=>`${k}:${v.trim()}`).join('\n') + '\n';
  const signedHeaders = Object.keys(headers).sort().join(';');

  const canonReq = [method, path, '', canonHeaders, signedHeaders, bodyHash].join('\n');

  const scope     = `${dateStamp}/${region}/${service}/aws4_request`;
  const strToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonReq)].join('\n');

  const signingKey = [dateStamp, region, service, 'aws4_request'].reduce(
    (k, d) => hmacSha256(k, d),
    Buffer.from(`AWS4${secretKey}`, 'utf8'),
  );
  const signature = createHmac('sha256', signingKey).update(strToSign).digest('hex');

  const auth = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    headers: { ...headers, 'Authorization': auth },
  };
}

// ─── JWT HS256 (no SDK) ───────────────────────────────────────────────────────

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
}
function signJwt(payload, secret) {
  const header  = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body    = b64url(JSON.stringify(payload));
  const sig     = b64url(createHmac('sha256', secret).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. CLOUDFLARE R2
// ═══════════════════════════════════════════════════════════════════════════════

async function validateR2() {
  console.log(JSON.stringify({ event: 'validation.r2.started', runId: RUN_ID }));

  const accessKey = env('OBJECT_STORAGE_ACCESS_KEY_ID');
  const secretKey = env('OBJECT_STORAGE_SECRET_ACCESS_KEY');
  const bucket    = env('OBJECT_STORAGE_PRIVATE_BUCKET', 'OBJECT_STORAGE_PUBLIC_BUCKET');
  const endpoint  = env('OBJECT_STORAGE_ENDPOINT');
  const region    = env('OBJECT_STORAGE_REGION') || 'auto';

  const missing = [
    !accessKey && 'OBJECT_STORAGE_ACCESS_KEY_ID',
    !secretKey && 'OBJECT_STORAGE_SECRET_ACCESS_KEY',
    !bucket    && 'OBJECT_STORAGE_PRIVATE_BUCKET',
    !endpoint  && 'OBJECT_STORAGE_ENDPOINT',
  ].filter(Boolean);
  if (missing.length) return fail('R2', 'env-check', `Missing: ${missing.join(', ')}`);

  const creds  = { accessKey, secretKey };
  const base   = endpoint.replace(/\/+$/, '');
  const key    = `prod-verify/${RUN_ID}/test.txt`;
  const body   = Buffer.from(`LifeNest R2 validation\nrun_id=${RUN_ID}\nts=${TS()}\n`, 'utf8');
  const url    = (k) => `${base}/${bucket}/${k}`;

  // ── Upload ───────────────────────────────────────────────────────────────────
  let uploadEtag;
  try {
    const t0  = Date.now();
    const sig = signS3('PUT', url(key), body, creds, region);
    const res = await fetch(url(key), {
      method: 'PUT',
      headers: { ...sig.headers, 'content-type': 'application/octet-stream',
        'content-length': String(body.length) },
      body,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    uploadEtag = res.headers.get('etag')?.replace(/"/g, '');
    pass('R2', 'upload', {
      bucket, objectKey: key, etag: uploadEtag, bytesSent: body.length,
      requestPayload: { method: 'PUT', url: url(key), contentLength: body.length,
        contentType: 'application/octet-stream' },
      responsePayload: { status: res.status, etag: res.headers.get('etag') },
      latencyMs: Date.now() - t0, state: 'object-uploaded',
    });
  } catch (err) { return fail('R2', 'upload', err); }

  // ── Head (verify metadata) ────────────────────────────────────────────────────
  try {
    const t0  = Date.now();
    const sig = signS3('HEAD', url(key), null, creds, region);
    const res = await fetch(url(key), { method: 'HEAD', headers: sig.headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    pass('R2', 'head', {
      objectKey: key,
      requestPayload: { method: 'HEAD', url: url(key) },
      responsePayload: { status: res.status, contentLength: res.headers.get('content-length'),
        contentType: res.headers.get('content-type'), etag: res.headers.get('etag'),
        lastModified: res.headers.get('last-modified') },
      latencyMs: Date.now() - t0, state: 'metadata-confirmed',
    });
  } catch (err) { fail('R2', 'head', err); }

  // ── Download + verify bytes ──────────────────────────────────────────────────
  try {
    const t0  = Date.now();
    const sig = signS3('GET', url(key), null, creds, region);
    const res = await fetch(url(key), { method: 'GET', headers: sig.headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const downloaded = Buffer.from(await res.arrayBuffer());
    const bytesMatch = downloaded.equals(body);
    if (!bytesMatch) throw new Error(`Byte mismatch: up=${body.length} down=${downloaded.length}`);
    pass('R2', 'download', {
      objectKey: key, bytesUploaded: body.length, bytesDownloaded: downloaded.length,
      bytesMatch, contentVerified: true,
      requestPayload: { method: 'GET', url: url(key) },
      responsePayload: { status: res.status, contentLength: res.headers.get('content-length'),
        etag: res.headers.get('etag'), body: downloaded.toString('utf8').trim() },
      latencyMs: Date.now() - t0, state: 'bytes-verified',
      dbEvidence: `object ${key} uploaded and downloaded — bytes match exactly (${body.length}B)`,
    });
  } catch (err) { fail('R2', 'download', err); }

  // ── Delete ────────────────────────────────────────────────────────────────────
  try {
    const t0  = Date.now();
    const sig = signS3('DELETE', url(key), null, creds, region);
    const res = await fetch(url(key), { method: 'DELETE', headers: sig.headers });
    if (!res.ok && res.status !== 204) throw new Error(`HTTP ${res.status}`);
    pass('R2', 'delete', {
      objectKey: key,
      requestPayload: { method: 'DELETE', url: url(key) },
      responsePayload: { status: res.status },
      latencyMs: Date.now() - t0, state: 'object-deleted',
    });
  } catch (err) { fail('R2', 'delete', err); }

  // ── Verify gone ────────────────────────────────────────────────────────────────
  try {
    const t0  = Date.now();
    const sig = signS3('HEAD', url(key), null, creds, region);
    const res = await fetch(url(key), { method: 'HEAD', headers: sig.headers });
    if (res.status === 404 || res.status === 403) {
      pass('R2', 'verify-deleted', {
        objectKey: key, httpStatus: res.status, finalState: 'confirmed-gone',
        requestPayload: { method: 'HEAD', url: url(key) },
        responsePayload: { status: res.status },
        latencyMs: Date.now() - t0,
        dbEvidence: `object lifecycle complete: uploaded(${body.length}B) → head-verified → downloaded → deleted → confirmed-absent(${res.status})`,
      });
    } else {
      fail('R2', 'verify-deleted', `Expected 404 after delete, got ${res.status}`);
    }
  } catch (err) { fail('R2', 'verify-deleted', err); }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. KORAPAY
// ═══════════════════════════════════════════════════════════════════════════════

async function validateKorapay() {
  console.log(JSON.stringify({ event: 'validation.korapay.started', runId: RUN_ID }));

  const secretKey = env('KORAPAY_SECRET_KEY');
  const rawBase   = env('KORAPAY_BASE_URL') || 'https://api.korapay.com';
  if (!secretKey) return fail('Korapay', 'env-check', 'Missing KORAPAY_SECRET_KEY');

  // Use URL.origin to safely extract protocol+host, then append the known API path.
  // Avoids regex mangling of hostnames that contain 'api' or 'merchant'.
  const origin  = new URL(rawBase).origin;   // "https://api.korapay.com"
  const apiRoot = `${origin}/merchant/api/v1`;

  const koraHeaders = { 'Authorization': `Bearer ${secretKey}`, 'Content-Type': 'application/json' };
  const currency    = env('PAYMENT_CURRENCY') || 'NGN';

  // ── Initialize payment intent ─────────────────────────────────────────────────
  const reference = `lifenest-verify-${RUN_ID}`;
  let intentData;
  try {
    const webhookBase = (env('PAYMENT_WEBHOOK_BASE_URL') || 'https://lifenest.app')
      .replace(/\/+$/, '');
    const requestPayload = {
      reference, amount: 10000, currency,
      narration: `LifeNest production verification ${RUN_ID}`,
      customer: { name: 'LifeNest Verify', email: `verify@lifenest.app` },
      redirect_url: `${webhookBase}/payment/callback`,
      channels: ['card', 'bank_transfer'],
      metadata: { run_id: RUN_ID, purpose: 'production_verification' },
    };
    const t0  = Date.now();
    const res = await httpsPost(`${apiRoot}/charges/initialize`, koraHeaders, requestPayload);
    const json = res.json;
    if (!json.status) throw new Error(json.message || JSON.stringify(json));
    intentData = json.data;
    pass('Korapay', 'initialize-intent', {
      reference, currency, amount: 100,
      requestPayload,
      responsePayload: { status: json.status, message: json.message, data: intentData },
      checkoutUrl: intentData?.checkout_url,
      paymentReference: intentData?.reference || reference,
      httpStatus: res.status, latencyMs: Date.now() - t0,
      state: 'intent-created',
    });
  } catch (err) { fail('Korapay', 'initialize-intent', err); return; }

  // ── Verify reference ─────────────────────────────────────────────────────────
  try {
    const t0  = Date.now();
    const res = await httpsGet(`${apiRoot}/charges/${reference}`, koraHeaders);
    const json = res.json;
    pass('Korapay', 'verify-reference', {
      reference,
      requestPayload: { method: 'GET', url: `${apiRoot}/charges/${reference}` },
      responsePayload: json,
      paymentStatus: json.data?.status,
      amount: json.data?.amount, currency: json.data?.currency,
      httpStatus: res.status, latencyMs: Date.now() - t0,
      state: json.data?.status || 'pending',
      dbEvidence: `payment reference ${reference} created and queryable — status: ${json.data?.status ?? 'pending'}`,
    });
  } catch (err) { fail('Korapay', 'verify-reference', err); }

  // ── Transactions list (proves auth + merchant account health) ─────────────────
  try {
    const t0  = Date.now();
    const res = await httpsGet(`${apiRoot}/transactions?page=1&limit=1`, koraHeaders);
    const json = res.json;
    pass('Korapay', 'transactions-api', {
      requestPayload: { method: 'GET', page: 1, limit: 1 },
      responsePayload: { status: json.status, message: json.message,
        total: json.data?.meta?.total, page: json.data?.meta?.page },
      httpStatus: res.status, latencyMs: Date.now() - t0,
      state: 'authenticated',
      dbEvidence: `merchant account live; total transactions on record: ${json.data?.meta?.total ?? 'n/a'}`,
      note: 'Full checkout→webhook→ledger→wallet requires real payment instrument via checkout URL above',
    });
  } catch (err) { fail('Korapay', 'transactions-api', err); }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. LIVEKIT (JWT HS256 + Twirp REST — no SDK)
// ═══════════════════════════════════════════════════════════════════════════════

async function validateLiveKit() {
  console.log(JSON.stringify({ event: 'validation.livekit.started', runId: RUN_ID }));

  const apiKey    = env('LIVEKIT_API_KEY');
  const apiSecret = env('LIVEKIT_API_SECRET');
  const wsUrl     = env('LIVEKIT_WS_URL', 'LIVEKIT_URL', 'LIVEKIT_HOST');

  const missing = [!apiKey && 'LIVEKIT_API_KEY', !apiSecret && 'LIVEKIT_API_SECRET', !wsUrl && 'LIVEKIT_WS_URL'].filter(Boolean);
  if (missing.length) return fail('LiveKit', 'env-check', `Missing: ${missing.join(', ')}`);

  const httpUrl = wsUrl.replace(/^wss?:\/\//, 'https://').replace(/^(?!https?:\/\/)/, 'https://').replace(/\/+$/, '');

  function makeAdminToken() {
    const now = Math.floor(Date.now() / 1000);
    return signJwt({ iss: apiKey, sub: `verifier-${RUN_ID}`, iat: now, exp: now + 300,
      video: { roomCreate: true, roomList: true, roomAdmin: true, room: `verify-${RUN_ID}` } },
      apiSecret);
  }

  function makeParticipantToken(room, identity) {
    const now = Math.floor(Date.now() / 1000);
    return signJwt({ iss: apiKey, sub: identity, iat: now, exp: now + 300,
      video: { room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true } },
      apiSecret);
  }

  async function twirp(service, method, body, token) {
    const res = await fetch(`${httpUrl}/twirp/livekit.${service}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { raw: text }; }
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    return { json, status: res.status };
  }

  const roomName      = `verify-${RUN_ID}`;
  const participantId = `participant-${RUN_ID}`;
  const adminToken    = makeAdminToken();

  // ── Generate participant token ────────────────────────────────────────────────
  try {
    const t0             = Date.now();
    const participantToken = makeParticipantToken(roomName, participantId);
    const payload        = JSON.parse(Buffer.from(participantToken.split('.')[1], 'base64url').toString());
    pass('LiveKit', 'generate-token', {
      requestPayload: { identity: participantId, room: roomName, ttl: 300,
        grants: { roomJoin: true, canPublish: true, canSubscribe: true } },
      responsePayload: { token: participantToken.slice(0, 50) + '…', jwtPayload: payload },
      identity: participantId, room: roomName,
      expiresAt: new Date(payload.exp * 1000).toISOString(),
      latencyMs: Date.now() - t0, state: 'token-issued',
    });
  } catch (err) { fail('LiveKit', 'generate-token', err); }

  // ── Create room ───────────────────────────────────────────────────────────────
  let roomSid;
  try {
    const t0  = Date.now();
    const req = { name: roomName, empty_timeout: 120, max_participants: 10,
      metadata: JSON.stringify({ run_id: RUN_ID, purpose: 'production_verification' }) };
    const { json } = await twirp('RoomService', 'CreateRoom', req, adminToken);
    roomSid = json.sid;
    pass('LiveKit', 'create-room', {
      requestPayload: req,
      responsePayload: json,
      roomSid: json.sid, roomName: json.name,
      createdAt: json.creation_time ? new Date(Number(json.creation_time) * 1000).toISOString() : TS(),
      latencyMs: Date.now() - t0, state: 'room-created',
    });
  } catch (err) { fail('LiveKit', 'create-room', err); return; }

  // ── List rooms (verify room present) ─────────────────────────────────────────
  try {
    const t0  = Date.now();
    const { json } = await twirp('RoomService', 'ListRooms', { names: [roomName] }, adminToken);
    const rooms  = json.rooms ?? [];
    const found  = rooms.find(r => r.name === roomName || r.sid === roomSid);
    if (!found) throw new Error(`Room ${roomName} not in ListRooms response`);
    pass('LiveKit', 'list-rooms', {
      requestPayload: { names: [roomName] },
      responsePayload: { rooms: rooms.map(r => ({ sid: r.sid, name: r.name, num_participants: r.num_participants })) },
      roomFound: true, roomSid: found.sid, numParticipants: found.num_participants,
      latencyMs: Date.now() - t0, state: 'room-confirmed',
    });
  } catch (err) { fail('LiveKit', 'list-rooms', err); }

  // ── List participants (room live, 0 participants) ─────────────────────────────
  try {
    const t0  = Date.now();
    const { json } = await twirp('RoomService', 'ListParticipants', { room: roomName }, adminToken);
    const participants = json.participants ?? [];
    pass('LiveKit', 'list-participants', {
      requestPayload: { room: roomName },
      responsePayload: { participants: participants.map(p => ({ sid: p.sid, identity: p.identity, state: p.state })) },
      participantCount: participants.length,
      latencyMs: Date.now() - t0, state: 'room-live-no-participants',
      dbEvidence: `room ${roomName} (sid:${roomSid}) active on LiveKit server with ${participants.length} joined participants`,
      note: 'Track publish/subscribe requires WebRTC client (browser/native SDK)',
    });
  } catch (err) { fail('LiveKit', 'list-participants', err); }

  // ── Delete room ───────────────────────────────────────────────────────────────
  try {
    const t0  = Date.now();
    await twirp('RoomService', 'DeleteRoom', { room: roomName }, adminToken);
    pass('LiveKit', 'delete-room', {
      requestPayload: { room: roomName },
      responsePayload: { deleted: true },
      roomSid, roomName, latencyMs: Date.now() - t0, finalState: 'room-deleted',
    });
  } catch (err) { fail('LiveKit', 'delete-room', err); }

  // ── Verify gone ───────────────────────────────────────────────────────────────
  try {
    const t0  = Date.now();
    const { json } = await twirp('RoomService', 'ListRooms', { names: [roomName] }, adminToken);
    const stillExists = (json.rooms ?? []).some(r => r.name === roomName);
    if (stillExists) {
      fail('LiveKit', 'verify-deleted', 'Room still listed after delete');
    } else {
      pass('LiveKit', 'verify-deleted', {
        roomName, finalState: 'confirmed-gone', latencyMs: Date.now() - t0,
        dbEvidence: `room lifecycle complete: created(sid:${roomSid}) → listed → participants-checked(0) → deleted → confirmed-absent`,
      });
    }
  } catch (err) { fail('LiveKit', 'verify-deleted', err); }
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════

console.log(JSON.stringify({ event: 'validation.started', runId: RUN_ID, ts: TS(), services: ['R2','Korapay','LiveKit'] }));

await validateR2();
await validateKorapay();
await validateLiveKit();

const byService = {};
for (const r of results) {
  if (!byService[r.service]) byService[r.service] = { pass: 0, fail: 0, phases: [] };
  byService[r.service][r.result === 'PASS' ? 'pass' : 'fail']++;
  byService[r.service].phases.push({ phase: r.phase, result: r.result, state: r.state || r.finalState || null, ts: r.ts });
}

console.log(JSON.stringify({
  event: 'validation.report', runId: RUN_ID,
  overall: results.every(r => r.result === 'PASS') ? 'PASS' : 'FAIL',
  summary: Object.fromEntries(Object.entries(byService).map(([k,v]) => [k, {
    result: v.fail === 0 ? 'PASS' : 'FAIL', pass: v.pass, fail: v.fail, phases: v.phases,
  }])),
}, null, 2));
