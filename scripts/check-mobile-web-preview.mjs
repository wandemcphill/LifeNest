const args = process.argv.slice(2);
const strict = args.includes('--strict');

function readOption(name) {
  const index = args.indexOf(name);
  if (index < 0) {
    return null;
  }

  const value = args[index + 1];
  if (!value || value.startsWith('--')) {
    console.error(`${name} requires a value.`);
    process.exit(1);
  }

  return value;
}

function readInteger(name, fallback, minimum = 1) {
  const value = readOption(name) ?? process.env[`LIFENEST_MOBILE_PREVIEW_${name.slice(2).replaceAll('-', '_').toUpperCase()}`];
  if (value == null) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < minimum) {
    console.error(`${name} must be an integer greater than or equal to ${minimum}.`);
    process.exit(1);
  }

  return parsed;
}

if (args.includes('--help')) {
  console.log(`
Usage: node scripts/check-mobile-web-preview.mjs [--strict] [--url URL] [--timeout-ms N] [--retries N] [--retry-delay-ms N]

Defaults:
  URL: http://127.0.0.1:8094/
  timeout: 10000ms
  retries: 2

Environment:
  LIFENEST_MOBILE_PREVIEW_URL
  LIFENEST_MOBILE_PREVIEW_TIMEOUT_MS
  LIFENEST_MOBILE_PREVIEW_RETRIES
  LIFENEST_MOBILE_PREVIEW_RETRY_DELAY_MS
`.trim());
  process.exit(0);
}

const url = readOption('--url') ?? process.env.LIFENEST_MOBILE_PREVIEW_URL ?? 'http://127.0.0.1:8094/';
const timeoutMs = readInteger('--timeout-ms', 10000);
const retries = readInteger('--retries', 2, 0);
const retryDelayMs = readInteger('--retry-delay-ms', 1000);

function finishUnavailable(message, details = []) {
  console.log(`${message} Start it with \`npm run start:mobile-web\` before running this check.`);
  for (const detail of details) {
    console.log(detail);
  }
  process.exit(strict ? 1 : 0);
}

function previewDiagnostics() {
  return [
    `Preview URL: ${url}`,
    `Attempts: ${retries + 1}`,
    `Per-attempt timeout: ${timeoutMs}ms`,
    `Retry delay: ${retryDelayMs}ms`,
    'Override with LIFENEST_MOBILE_PREVIEW_URL, LIFENEST_MOBILE_PREVIEW_TIMEOUT_MS, LIFENEST_MOBILE_PREVIEW_RETRIES, or LIFENEST_MOBILE_PREVIEW_RETRY_DELAY_MS.',
  ];
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function fetchPreview() {
  return fetch(url, {
    headers: { accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

let lastError = null;
for (let attempt = 1; attempt <= retries + 1; attempt += 1) {
  try {
    const response = await fetchPreview();

    if (!response.ok) {
      console.error(`LifeNest mobile preview returned HTTP ${response.status} at ${url}.`);
      process.exit(1);
    }

    const body = await response.text();
    if (!/<title>\s*LifeNest\s*<\/title>/i.test(body)) {
      console.error('LifeNest mobile preview responded without the app title.');
      console.error(`Preview URL: ${url}`);
      console.error(`Response snippet: ${body.slice(0, 240).replace(/\s+/g, ' ').trim()}`);
      process.exit(1);
    }

    console.log(`LifeNest mobile preview is reachable at ${url}.`);
    process.exit(0);
  } catch (error) {
    lastError = error;
    if (attempt <= retries) {
      await sleep(retryDelayMs);
    }
  }
}

const detail = lastError?.message ? ` Last error: ${lastError.message}.` : '';
finishUnavailable(`LifeNest mobile preview is not reachable at ${url}.${detail}`, previewDiagnostics());
