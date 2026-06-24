# Agent Handoff: Production Service Validation (R2 · Korapay · LiveKit)

For agents validating these services in other LifeNest app projects.
The owner's preference is to run all production verification through the **Render shell**, not locally.

---

## How to run

All validation runs from the Render dashboard → target service → **Shell** tab.

The validation script is a plain `.mjs` file with **zero external dependencies** (only Node built-ins: `node:crypto`, `node:https`). It does not require TypeScript, tsc, or any SDK.

**Fetch and run pattern:**
```bash
curl -H "Authorization: token $GITHUB_TOKEN" -fsSL \
  "https://raw.githubusercontent.com/Mastermcphill/LifeNest/main/scripts/run-production-service-validation.mjs" \
  -o /tmp/validate.mjs && \
cp /tmp/validate.mjs /opt/render/project/src/apps/api/validate.mjs && \
node /opt/render/project/src/apps/api/validate.mjs
```

The script must be copied into the `apps/api/` directory before running — Node resolves `node_modules` relative to the file location, and the API directory is the only one with all production dependencies installed.

---

## Problems encountered and how each was resolved

### 1. TypeScript / tsc not available on Render

**Problem:** `scripts/run-api-direct-tests.mjs` requires tsc to compile `.spec.ts` files. tsc is a devDependency and is stripped from production builds on Render.

**Fix:** Write a standalone `.mjs` script (no TypeScript, no compilation step). Use only Node built-ins. The existing `run-production-service-validation.mjs` and `run-production-worker-verification.mjs` scripts follow this pattern.

---

### 2. bullmq / @aws-sdk / livekit-server-sdk not in node_modules

**Problem:** Neither `@aws-sdk/client-s3` nor `livekit-server-sdk` are installed anywhere on the Render worker service. The API's `node_modules` at `/opt/render/project/src/apps/api/node_modules` only contains runtime packages.

**Fix:**
- **R2:** Implement AWS Signature v4 manually using `node:crypto` (`createHmac`, `createHash`). Call the S3-compatible REST API directly with `fetch`. No SDK needed.
- **LiveKit:** Implement JWT HS256 signing manually using `node:crypto`. Call the LiveKit Twirp REST API directly (`POST /twirp/livekit.RoomService/CreateRoom` etc). No SDK needed.
- **Korapay:** Plain `node:https` POST/GET. No SDK ever needed.

---

### 3. Redis connection limit (BullMQ worker verification)

**Problem:** Render starter Redis has ~25 max connections. Production services consume most of them. Opening Queue + Worker + QueueEvents for all 4 queues simultaneously (12 connections) hits the limit with `ERR max number of clients reached`.

**Fix:** Run queues sequentially — open Queue + Worker + QueueEvents for one queue, wait for job completion, close all three connections, then move to the next queue. Peak usage is 3 connections at a time.

---

### 4. BullMQ rejects job IDs containing colons

**Problem:** BullMQ now validates custom job IDs and rejects any containing `:`. All idempotency keys in `queue-contracts.ts` used `:` as separator (e.g. `notification:${dedupeKey}`, `replay:${replayId}`). ISO timestamps in `runAt` fields also contain colons. This caused `Custom Id cannot contain :` errors on every scheduler enqueue in production.

**Fix:** Added `sanitiseJobId(raw: string)` in `queue-contracts.ts` that replaces all `:` with `_`. Applied it inside `queueJobId()` so all callers get clean IDs automatically. Also fixed `NotificationService` which was hand-rolling its own jobId outside the contract. Updated all test assertions that expected the old colon format.

---

### 5. REDIS_URL missing password (NOAUTH)

**Problem:** After Redis was secured with a password, the `REDIS_URL` env var on both `lifenest-api` and `lifenest-worker` Render services still pointed to the unauthenticated URL. All workers failed with `NOAUTH Authentication required`.

**Fix:** Update `REDIS_URL` on both services in Render dashboard → Environment to include the password:
```
redis://username:password@hostname:port
```

---

### 6. Cloudflare R2 env var names

The app does **not** use `R2_*` or `CLOUDFLARE_*` prefixes. The actual env vars are:

| Var | Purpose |
|---|---|
| `OBJECT_STORAGE_ACCESS_KEY_ID` | R2 access key |
| `OBJECT_STORAGE_SECRET_ACCESS_KEY` | R2 secret key |
| `OBJECT_STORAGE_ENDPOINT` | Full R2 endpoint URL |
| `OBJECT_STORAGE_PRIVATE_BUCKET` | Primary bucket name |
| `OBJECT_STORAGE_PUBLIC_BUCKET` | Public bucket name |
| `OBJECT_STORAGE_REGION` | Region (usually `auto`) |
| `OBJECT_STORAGE_PROVIDER` | Provider identifier |

---

### 7. Korapay env var names and URL format

Actual env vars:

| Var | Value format |
|---|---|
| `KORAPAY_SECRET_KEY` | `sk_...` |
| `KORAPAY_PUBLIC_KEY` | `pk_...` |
| `KORAPAY_BASE_URL` | `https://api.korapay.com/merchant/api/v1` |
| `KORAPAY_ENCRYPTION_KEY` | for encrypted card payloads |
| `KORAPAY_MODE` | `live` or `test` |

**Critical:** `KORAPAY_BASE_URL` already includes `/merchant/api/v1`. Use it verbatim — append endpoint paths directly:
```javascript
const apiRoot = rawBase.replace(/\/+$/, ''); // use exactly as supplied
// then: `${apiRoot}/charges/initialize`
```
Do NOT strip or re-normalise the URL. The hostname `api.korapay.com` contains the word `api`, so any regex like `/(api).*/` will corrupt it.

**Payload rules:**
- `amount` is in **kobo** (10000 = ₦100)
- `customer.email` must be a real-looking domain (`.internal` is rejected)
- `redirect_url` must be a real reachable URL — use `PAYMENT_WEBHOOK_BASE_URL` env var

**Use `node:https` instead of `fetch`** for Korapay calls. Node's built-in `fetch` (undici) sometimes throws `TypeError: fetch failed` for reasons unrelated to the network being down. `node:https` is reliable.

---

### 8. LiveKit env var names

| Var | Purpose |
|---|---|
| `LIVEKIT_API_KEY` | API key |
| `LIVEKIT_API_SECRET` | API secret for JWT signing |
| `LIVEKIT_WS_URL` | WebSocket URL (`wss://...`) |

**Note:** The env var is `LIVEKIT_WS_URL`, not `LIVEKIT_URL` or `LIVEKIT_HOST`.

Convert to HTTPS for REST calls:
```javascript
const httpUrl = wsUrl.replace(/^wss?:\/\//, 'https://');
```

LiveKit uses the **Twirp protocol** for room management. All calls are POST with JSON body:
```
POST https://{host}/twirp/livekit.RoomService/{Method}
Authorization: Bearer <admin-jwt>
Content-Type: application/json
```

Admin JWT needs these grants: `{ roomCreate: true, roomList: true, roomAdmin: true }`.
Participant JWT needs: `{ roomJoin: true, canPublish: true, canSubscribe: true }`.

JWT is plain HS256 — implementable with `node:crypto` without the SDK:
```javascript
function signJwt(payload, secret) {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body   = b64url(JSON.stringify(payload));
  const sig    = b64url(createHmac('sha256', secret).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}
```

**Track publish/subscribe is WebRTC client-side only.** Server-side validation stops at room creation, listing participants, and deletion. That is the full extent of what can be verified from a shell.

---

## What the validation proves for each service

| Service | What is proven server-side |
|---|---|
| **R2** | Upload → metadata confirmed → bytes downloaded and verified → object deleted → confirmed absent (404). Full object lifecycle. |
| **Korapay** | Payment intent created on gateway → reference queryable with status `processing` → merchant account authenticated. Webhook/ledger/wallet requires real card through checkout URL. |
| **LiveKit** | Token issued (HS256 JWT) → room created on server (SID returned) → room listed → participants confirmed → room deleted → confirmed absent. Track publishing requires WebRTC client. |
