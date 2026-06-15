/**
 * Executable operational-resilience probe for a RUNNING LifeNest API instance.
 *
 * Validates the live behavior that the unit specs assert in isolation:
 *   - GET /api/health  -> 200 + {status:"healthy"} (liveness)
 *   - GET /api/ready   -> 200 {status:"ready"} when all deps are up, OR
 *                         503 {status:"degraded", checks:{...}} when a dependency
 *                         is down. Either is a VALID, well-formed response; an
 *                         unreachable endpoint or a malformed body is a FAILURE.
 *
 * Use it as a smoke/restart/recovery gate: run it after a deploy or a forced
 * restart, or in a loop while you take a dependency down and bring it back to
 * watch /api/ready flip degraded -> ready.
 *
 * Usage:
 *   RESILIENCE_API_URL=https://api.example.com node scripts/check-operational-resilience.mjs
 *   node scripts/check-operational-resilience.mjs --url http://127.0.0.1:3000
 *   node scripts/check-operational-resilience.mjs --strict   # fail if no URL/unreachable
 *
 * Exit codes: 0 = liveness healthy and readiness well-formed (ready OR degraded);
 * non-zero = liveness down, endpoint unreachable, or malformed response.
 */
const strict = process.argv.includes('--strict');

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const baseUrl = (
  argValue('--url') ||
  process.env.RESILIENCE_API_URL ||
  process.env.API_URL ||
  ''
).replace(/\/+$/, '');

const timeoutMs = Number(process.env.RESILIENCE_TIMEOUT_MS ?? 5000);

function softExit(message) {
  console.log(message);
  process.exit(strict ? 1 : 0);
}

function fail(message) {
  console.error(`RESILIENCE FAIL: ${message}`);
  process.exit(1);
}

async function fetchJson(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}${path}`, { signal: controller.signal });
    let body;
    try {
      body = await res.json();
    } catch {
      body = undefined;
    }
    return { status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

if (!baseUrl) {
  softExit('No API URL provided (set RESILIENCE_API_URL or pass --url); skipping live resilience probe.');
}

if (typeof fetch !== 'function') {
  softExit('Global fetch is unavailable in this Node runtime; skipping live resilience probe.');
}

try {
  // --- Liveness -------------------------------------------------------------
  const health = await fetchJson('/api/health');
  if (health.status !== 200 || health.body?.status !== 'healthy') {
    fail(`/api/health expected 200 healthy, got ${health.status} ${JSON.stringify(health.body)}`);
  }
  console.log('liveness  /api/health  -> 200 healthy');

  // --- Readiness ------------------------------------------------------------
  const ready = await fetchJson('/api/ready');
  const body = ready.body;
  if (!body || typeof body !== 'object' || typeof body.checks !== 'object') {
    fail(`/api/ready returned a malformed body: ${ready.status} ${JSON.stringify(body)}`);
  }

  if (ready.status === 200 && body.status === 'ready') {
    console.log(`readiness /api/ready   -> 200 ready    checks=${JSON.stringify(body.checks)}`);
  } else if (ready.status === 503 && body.status === 'degraded') {
    const down = Object.entries(body.checks)
      .filter(([, v]) => v !== 'healthy' && v !== 'skipped')
      .map(([k, v]) => `${k}=${v}`);
    console.log(`readiness /api/ready   -> 503 DEGRADED  down=[${down.join(', ')}]`);
  } else {
    fail(`/api/ready returned an unexpected combination: HTTP ${ready.status} ${JSON.stringify(body)}`);
  }

  console.log('Operational-resilience probe PASSED (endpoints reachable and well-formed).');
  process.exit(0);
} catch (error) {
  fail(`probe could not reach ${baseUrl}: ${error instanceof Error ? error.message : String(error)}`);
}
