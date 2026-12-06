/**
 * Sandbox-only Paystack/Korapay provider certification.
 *
 * - Refuses sk_live_/pk_live_ credentials.
 * - Calls real provider TEST/sandbox APIs for initialize + verify.
 * - Does NOT open checkout or complete a card charge.
 * - Refund APIs are called only when SANDBOX_SETTLED_PAYMENT_REFERENCE is set
 *   (optional SANDBOX_SETTLED_PAYMENT_PROVIDER=paystack|korapay).
 * - Never prints secret values.
 *
 * Usage: node scripts/sandbox-payment-provider-certification.mjs
 */
import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiRequire = createRequire(resolve(root, 'apps/api/package.json'));
const outDir = resolve(root, 'docs');
const reportPath = resolve(outDir, 'SANDBOX_PAYMENT_PROVIDER_CERTIFICATION.md');
const jsonPath = resolve(root, '.tmp/sandbox-payment-certification.json');

function loadDotEnv(filePath) {
  if (!existsSync(filePath)) {
    return;
  }
  for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || `${process.env[key] || ''}`.trim() === '') {
      process.env[key] = value;
    }
  }
}

function env(name) {
  return `${process.env[name] || ''}`.trim();
}

function classifySecret(value) {
  if (!value) return { kind: 'missing', len: 0 };
  if (/^sk_live_|^pk_live_/.test(value)) return { kind: 'live', len: value.length, prefix: value.slice(0, 8) };
  if (/^sk_test_|^pk_test_/.test(value)) return { kind: 'test', len: value.length, prefix: value.slice(0, 8) };
  if (/^whsec_/.test(value)) return { kind: 'whsec', len: value.length, prefix: 'whsec_' };
  if (value.length <= 4) return { kind: 'placeholder', len: value.length };
  return { kind: 'opaque', len: value.length };
}

function assertSandboxOnly(label, value) {
  const info = classifySecret(value);
  if (info.kind === 'live') {
    throw new Error(`${label} looks like a LIVE credential (${info.prefix}…). Sandbox certification refuses live keys.`);
  }
  return info;
}

function check(name, ok, detail = '') {
  return { name, ok: Boolean(ok), detail: `${detail || ''}`.trim() };
}

async function certifyPaystack(PaystackProvider) {
  const secret = env('PAYSTACK_SECRET_KEY');
  const webhookSecret = env('PAYSTACK_WEBHOOK_SECRET') || secret;
  const secretInfo = assertSandboxOnly('PAYSTACK_SECRET_KEY', secret);
  const webhookInfo = assertSandboxOnly('PAYSTACK_WEBHOOK_SECRET', webhookSecret);
  const checks = [];

  if (secretInfo.kind === 'missing' || secretInfo.kind === 'placeholder') {
    checks.push(check('paystack.credentials', false, 'PAYSTACK_SECRET_KEY missing or placeholder'));
    return { provider: 'paystack', status: 'blocked', checks, secretInfo, webhookInfo };
  }
  if (secretInfo.kind !== 'test') {
    checks.push(
      check(
        'paystack.credentials',
        false,
        `Expected sk_test_ secret for sandbox; got kind=${secretInfo.kind}`,
      ),
    );
    return { provider: 'paystack', status: 'blocked', checks, secretInfo, webhookInfo };
  }
  checks.push(check('paystack.credentials', true, `test secret present (${secretInfo.prefix}…)`));

  const provider = new PaystackProvider({ secretKey: secret });
  const reference = `LN-SANDBOX-${Date.now()}-${randomUUID().slice(0, 8)}`;
  let initialize;
  try {
    initialize = await provider.initializeTransactionLive({
      amount: 100,
      currency: 'NGN',
      reference,
      email: 'sandbox.cert@example.com',
      callbackUrl: 'https://example.com/payments/callback',
      metadata: { purpose: 'sandbox_certification', source: 'scripts/sandbox-payment-provider-certification.mjs' },
    });
    checks.push(
      check(
        'paystack.initialize',
        Boolean(initialize?.authorizationUrl),
        initialize?.authorizationUrl
          ? `checkout URL returned; reference=${reference}`
          : 'initialize returned without authorizationUrl',
      ),
    );
  } catch (error) {
    checks.push(
      check('paystack.initialize', false, error instanceof Error ? error.message : `${error}`),
    );
    return { provider: 'paystack', status: 'failed', checks, secretInfo, webhookInfo, reference };
  }

  let verifyStatus = 'unknown';
  try {
    const verified = await provider.verifyTransaction(reference);
    const data =
      verified && typeof verified === 'object' && verified.data && typeof verified.data === 'object'
        ? verified.data
        : {};
    verifyStatus = `${data.status || verified?.message || 'unconfirmed'}`.toLowerCase();
    const notPaid = !['success', 'successful', 'paid', 'completed'].includes(verifyStatus);
    checks.push(
      check(
        'paystack.verify_unpaid',
        notPaid,
        `verify status=${verifyStatus || 'empty'} (expected unpaid/abandoned before checkout)`,
      ),
    );
  } catch (error) {
    checks.push(
      check('paystack.verify_unpaid', false, error instanceof Error ? error.message : `${error}`),
    );
  }

  const rawBody = Buffer.from(
    JSON.stringify({
      event: 'charge.success',
      data: { reference, status: 'success', amount: 10000, currency: 'NGN' },
    }),
    'utf8',
  );
  const legacySig = createHmac('sha512', secret).update(rawBody).digest('hex');
  const legacyOk = provider.verifyWebhookSignature({
    payload: rawBody,
    signature: legacySig,
    secret,
  });
  checks.push(check('paystack.webhook_legacy_hmac', legacyOk, 'x-paystack-signature round-trip'));

  if (webhookInfo.kind === 'whsec') {
    const timestamp = Math.floor(Date.now() / 1000);
    const signed = `${timestamp}.${rawBody.toString('utf8')}`;
    const digest = createHmac('sha512', webhookSecret).update(signed).digest('hex');
    const header = `t=${timestamp},v1=${digest}`;
    const modernOk = provider.verifyWebhookSignature({
      payload: rawBody,
      signedHeader: header,
      secret: webhookSecret,
      nowSeconds: timestamp,
    });
    checks.push(check('paystack.webhook_modern_hmac', modernOk, 'Paystack-Signature t/v1 round-trip'));
  } else {
    checks.push(
      check(
        'paystack.webhook_modern_hmac',
        false,
        'PAYSTACK_WEBHOOK_SECRET is not a whsec_ signing secret; modern header path not sandbox-certified',
      ),
    );
  }

  const failed = checks.some((item) => !item.ok && item.name !== 'paystack.webhook_modern_hmac');
  const status = failed ? 'failed' : checks.every((item) => item.ok) ? 'passed' : 'passed_with_gaps';
  return {
    provider: 'paystack',
    status,
    checks,
    secretInfo,
    webhookInfo,
    reference,
    authorizationUrlPresent: Boolean(initialize?.authorizationUrl),
    verifyStatus,
  };
}

async function certifyKorapay(KorapayProvider) {
  const secret = env('KORAPAY_SECRET_KEY') || env('KORA_SECRET_KEY');
  // Official Korapay signing uses the merchant secret key; optional webhook alias last.
  const webhookSecret = secret || env('KORAPAY_WEBHOOK_SECRET');
  const secretInfo = assertSandboxOnly('KORAPAY_SECRET_KEY', secret);
  const webhookInfo = assertSandboxOnly('KORAPAY_WEBHOOK_SECRET', webhookSecret);
  const checks = [];

  if (secretInfo.kind === 'missing' || secretInfo.kind === 'placeholder') {
    checks.push(
      check(
        'korapay.credentials',
        false,
        'KORAPAY_SECRET_KEY / KORA_SECRET_KEY missing or placeholder — cannot sandbox-certify Korapay',
      ),
    );
    return { provider: 'korapay', status: 'blocked', checks, secretInfo, webhookInfo };
  }

  checks.push(check('korapay.credentials', true, `secret present (kind=${secretInfo.kind})`));
  const provider = new KorapayProvider({ secretKey: secret });
  const reference = `LN-KORA-SANDBOX-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const webhookBase =
    env('PAYMENT_WEBHOOK_BASE_URL') || env('PUBLIC_API_BASE_URL') || env('API_PUBLIC_URL');
  const notificationUrl = webhookBase
    ? `${webhookBase.replace(/\/$/, '').replace(/\/api$/i, '')}/api/payments/webhooks/korapay`
    : undefined;

  let initialize;
  try {
    initialize = await provider.initializeTransactionLive({
      amount: 100,
      currency: 'NGN',
      reference,
      email: 'sandbox.cert@example.com',
      callbackUrl: 'https://example.com/payments/callback',
      webhookUrl: notificationUrl,
      metadata: { purpose: 'sandbox_certification' },
    });
    checks.push(
      check(
        'korapay.initialize',
        Boolean(initialize?.authorizationUrl || initialize?.checkoutUrl),
        `checkout URL returned; reference=${reference}`,
      ),
    );
  } catch (error) {
    checks.push(
      check('korapay.initialize', false, error instanceof Error ? error.message : `${error}`),
    );
    return { provider: 'korapay', status: 'failed', checks, secretInfo, webhookInfo, reference };
  }

  try {
    const verified = await provider.verifyTransaction(reference);
    const data =
      verified && typeof verified === 'object' && verified.data && typeof verified.data === 'object'
        ? verified.data
        : {};
    const statusText = `${data.status || data.transaction_status || verified?.message || 'unconfirmed'}`.toLowerCase();
    const notPaid = !['success', 'successful', 'paid', 'completed'].includes(statusText);
    checks.push(
      check('korapay.verify_unpaid', notPaid, `verify status=${statusText || 'empty'}`),
    );
  } catch (error) {
    checks.push(
      check('korapay.verify_unpaid', false, error instanceof Error ? error.message : `${error}`),
    );
  }

  const envelope = {
    event: 'charge.success',
    data: { reference, status: 'success', amount: 100, currency: 'NGN' },
  };
  const material = JSON.stringify(envelope.data);
  const expected = createHmac('sha256', webhookSecret).update(material).digest('hex');
  const ok = provider.verifyWebhookSignature({
    payload: Buffer.from(JSON.stringify(envelope), 'utf8'),
    signature: expected,
    secret: webhookSecret,
  });
  checks.push(check('korapay.webhook_data_hmac', ok, 'HMAC over data object only'));

  const status = checks.every((item) => item.ok) ? 'passed' : 'failed';
  return {
    provider: 'korapay',
    status,
    checks,
    secretInfo,
    webhookInfo,
    reference,
    authorizationUrlPresent: Boolean(initialize?.authorizationUrl || initialize?.checkoutUrl),
    notificationUrl: notificationUrl || null,
  };
}

async function certifyRefundLifecycle(PaystackProvider, KorapayProvider) {
  const settledReference = env('SANDBOX_SETTLED_PAYMENT_REFERENCE');
  const providerName = (env('SANDBOX_SETTLED_PAYMENT_PROVIDER') || 'paystack').toLowerCase();
  const checks = [];

  if (!settledReference) {
    checks.push(
      check(
        'refund.lifecycle.gated',
        false,
        'SANDBOX_SETTLED_PAYMENT_REFERENCE unset — paid→refund lifecycle not certified (no checkout automation)',
      ),
    );
    return {
      status: 'blocked',
      provider: providerName,
      settledReference: null,
      refundReference: null,
      checks,
      refundsCalled: false,
    };
  }

  const refundReference = `LN-SANDBOX-REFUND-${Date.now()}-${randomUUID().slice(0, 8)}`;
  let provider;
  let secret;

  if (providerName === 'korapay') {
    secret = env('KORAPAY_SECRET_KEY') || env('KORA_SECRET_KEY');
    assertSandboxOnly('KORAPAY_SECRET_KEY', secret);
    if (!secret || secret.length <= 4) {
      checks.push(check('refund.lifecycle.credentials', false, 'Korapay sandbox secret missing'));
      return {
        status: 'blocked',
        provider: providerName,
        settledReference,
        refundReference: null,
        checks,
        refundsCalled: false,
      };
    }
    provider = new KorapayProvider({ secretKey: secret });
  } else if (providerName === 'paystack') {
    secret = env('PAYSTACK_SECRET_KEY');
    const secretInfo = assertSandboxOnly('PAYSTACK_SECRET_KEY', secret);
    if (secretInfo.kind !== 'test') {
      checks.push(
        check(
          'refund.lifecycle.credentials',
          false,
          `Expected sk_test_ for refund probe; got kind=${secretInfo.kind}`,
        ),
      );
      return {
        status: 'blocked',
        provider: providerName,
        settledReference,
        refundReference: null,
        checks,
        refundsCalled: false,
      };
    }
    provider = new PaystackProvider({ secretKey: secret });
  } else {
    checks.push(
      check(
        'refund.lifecycle.provider',
        false,
        `Unsupported SANDBOX_SETTLED_PAYMENT_PROVIDER=${providerName}`,
      ),
    );
    return {
      status: 'blocked',
      provider: providerName,
      settledReference,
      refundReference: null,
      checks,
      refundsCalled: false,
    };
  }

  checks.push(
    check(
      'refund.lifecycle.credentials',
      true,
      `Using ${providerName} sandbox credentials against settled reference`,
    ),
  );

  let createOk = false;
  try {
    const created = await provider.createRefund({
      transaction: settledReference,
      reference: refundReference,
      currency: 'NGN',
      ...(providerName === 'korapay'
        ? { reason: 'sandbox_certification_refund_probe' }
        : { merchantNote: 'sandbox_certification_refund_probe' }),
    });
    const statusText = `${created?.data?.status || created?.status || created?.message || ''}`.toLowerCase();
    createOk = Boolean(created) && !/invalid|error|fail/.test(statusText);
    checks.push(
      check(
        'refund.lifecycle.createRefund',
        createOk,
        createOk
          ? `createRefund accepted; merchantRef=${refundReference}; status=${statusText || 'present'}`
          : `createRefund unexpected response status=${statusText || 'empty'}`,
      ),
    );
  } catch (error) {
    checks.push(
      check(
        'refund.lifecycle.createRefund',
        false,
        error instanceof Error ? error.message : `${error}`,
      ),
    );
  }

  try {
    const fetched = await provider.fetchRefund({ reference: refundReference });
    const present = Boolean(fetched?.data || fetched?.status || fetched?.message);
    checks.push(
      check(
        'refund.lifecycle.fetchRefund',
        present,
        present
          ? `fetchRefund returned payload for ${refundReference}`
          : 'fetchRefund returned empty payload',
      ),
    );
  } catch (error) {
    // create may have failed; fetch failure is still recorded honestly
    checks.push(
      check(
        'refund.lifecycle.fetchRefund',
        false,
        error instanceof Error ? error.message : `${error}`,
      ),
    );
  }

  const failed = checks.some((item) => !item.ok && item.name !== 'refund.lifecycle.gated');
  return {
    status: failed ? 'failed' : 'passed',
    provider: providerName,
    settledReference,
    refundReference,
    checks,
    refundsCalled: true,
  };
}

function renderReport(result) {
  const refundBlock = result.refundLifecycle || { status: 'blocked', checks: [] };
  const lines = [
    '# Sandbox Payment Provider Certification',
    '',
    `Date: ${result.checkedAt}`,
    `Run id: ${result.runId}`,
    '',
    '## Scope',
    '',
    '- Mode: **sandbox / test credentials only**.',
    '- Actions: provider initialize + verify (unpaid) + local webhook HMAC round-trip.',
    '- Refund APIs: only when `SANDBOX_SETTLED_PAYMENT_REFERENCE` is set; otherwise lifecycle marked blocked.',
    '- Explicitly **not** performed: card checkout completion, live keys, Render deploy, production DB changes from this script.',
    '- Secrets were not printed.',
    '',
    '## Results',
    '',
    `| Provider | Status |`,
    `| --- | --- |`,
    `| Paystack | **${result.paystack.status}** |`,
    `| Korapay | **${result.korapay.status}** |`,
    `| Refund lifecycle | **${refundBlock.status}** |`,
    `| Overall | **${result.overall}** |`,
    '',
  ];

  for (const block of [result.paystack, result.korapay]) {
    lines.push(`### ${block.provider}`);
    lines.push('');
    if (block.reference) lines.push(`- Reference: \`${block.reference}\``);
    if (block.verifyStatus) lines.push(`- Verify status: \`${block.verifyStatus}\``);
    if (typeof block.authorizationUrlPresent === 'boolean') {
      lines.push(`- Checkout URL returned: ${block.authorizationUrlPresent}`);
    }
    if (block.secretInfo) {
      lines.push(
        `- Secret classification: kind=\`${block.secretInfo.kind}\` len=${block.secretInfo.len}`,
      );
    }
    if (block.webhookInfo) {
      lines.push(
        `- Webhook secret classification: kind=\`${block.webhookInfo.kind}\` len=${block.webhookInfo.len}`,
      );
    }
    lines.push('');
    lines.push('| Check | Result | Detail |');
    lines.push('| --- | --- | --- |');
    for (const item of block.checks || []) {
      lines.push(`| ${item.name} | ${item.ok ? 'pass' : 'fail'} | ${item.detail.replace(/\|/g, '/')} |`);
    }
    lines.push('');
  }

  lines.push('### refund lifecycle');
  lines.push('');
  if (refundBlock.settledReference) {
    lines.push(`- Settled payment reference: \`${refundBlock.settledReference}\``);
  }
  if (refundBlock.provider) lines.push(`- Provider: \`${refundBlock.provider}\``);
  if (refundBlock.refundReference) {
    lines.push(`- Merchant refund reference: \`${refundBlock.refundReference}\``);
  }
  lines.push(`- Refund APIs called: ${Boolean(refundBlock.refundsCalled)}`);
  lines.push('');
  lines.push('| Check | Result | Detail |');
  lines.push('| --- | --- | --- |');
  for (const item of refundBlock.checks || []) {
    lines.push(`| ${item.name} | ${item.ok ? 'pass' : 'fail'} | ${item.detail.replace(/\|/g, '/')} |`);
  }
  lines.push('');

  lines.push('## Certification layers (honest)');
  lines.push('');
  lines.push('| Layer | Status |');
  lines.push('| --- | --- |');
  lines.push('| 1. Unit / direct API integrity suites | covered in CI |');
  lines.push('| 2. Disposable PostgreSQL concurrency | covered in CI |');
  lines.push(
    `| 3. Provider sandbox initialize/verify/local HMAC | **${result.overall === 'failed' ? 'failed' : result.overall === 'blocked' ? 'blocked' : 'partial/passed'}** |`,
  );
  lines.push('| 4. Public dashboard webhook delivery | **not tested** |');
  lines.push(
    `| 5. Full sandbox payment + refund lifecycle | **${refundBlock.status}** |`,
  );
  lines.push('| 6. Live-production charges/refunds | **not certified** |');
  lines.push('');

  lines.push('## Gaps / next steps');
  lines.push('');
  if (result.paystack.status === 'blocked' || result.paystack.status === 'failed') {
    lines.push(
      '- Ensure `PAYSTACK_SECRET_KEY` is a sandbox `sk_test_…` value in local `.env` (gitignored); live keys are refused.',
    );
  }
  if (result.korapay.status === 'blocked' || result.korapay.status === 'failed') {
    lines.push(
      '- Supply a valid Korapay **sandbox** merchant secret in local `.env` (gitignored), then re-run this script.',
    );
  }
  if (result.paystack.checks?.some((c) => c.name === 'paystack.webhook_modern_hmac' && !c.ok)) {
    lines.push(
      '- Configure a dedicated Paystack dashboard `whsec_` value as `PAYSTACK_WEBHOOK_SECRET` to certify the modern `Paystack-Signature` path (legacy HMAC was still checked with the API test secret).',
    );
  }
  if (refundBlock.status === 'blocked') {
    lines.push(
      '- Set `SANDBOX_SETTLED_PAYMENT_REFERENCE` (and optional `SANDBOX_SETTLED_PAYMENT_PROVIDER`) to a settled sandbox payment, then re-run to exercise createRefund + fetchRefund.',
    );
  }
  lines.push(
    '- Dashboard webhook delivery to a publicly reachable `/api/payments/webhooks/{provider}` URL was not exercised here (no tunnel/deploy).',
  );
  lines.push('- Card checkout completion is still manual; this script does not automate paid settlement.');
  lines.push('');
  lines.push('## Command');
  lines.push('');
  lines.push('```bash');
  lines.push('node scripts/sandbox-payment-provider-certification.mjs');
  lines.push('```');
  lines.push('');
  return `${lines.join('\n')}\n`;
}

async function main() {
  // Prefer gitignored .env values over stale shell/process env for certification.
  for (const key of [
    'PAYSTACK_SECRET_KEY',
    'PAYSTACK_PUBLIC_KEY',
    'PAYSTACK_WEBHOOK_SECRET',
    'PAYSTACK_BASE_URL',
    'KORAPAY_SECRET_KEY',
    'KORA_SECRET_KEY',
    'KORAPAY_PUBLIC_KEY',
    'KORAPAY_WEBHOOK_SECRET',
    'KORAPAY_BASE_URL',
    'SANDBOX_SETTLED_PAYMENT_REFERENCE',
    'SANDBOX_SETTLED_PAYMENT_PROVIDER',
    'PAYMENT_WEBHOOK_BASE_URL',
    'PUBLIC_API_BASE_URL',
    'API_PUBLIC_URL',
  ]) {
    delete process.env[key];
  }
  loadDotEnv(resolve(root, '.env'));
  loadDotEnv(resolve(root, 'apps/api/.env'));

  const ts = apiRequire('typescript');
  const loadTsClass = (relativePath, exportName) => {
    const sourcePath = resolve(root, relativePath);
    const source = readFileSync(sourcePath, 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
      fileName: sourcePath,
    });
    const module = { exports: {} };
    const loader = new Function('require', 'module', 'exports', outputText);
    loader(apiRequire, module, module.exports);
    return module.exports[exportName];
  };
  const PaystackProvider = loadTsClass(
    'apps/api/src/modules/payments/providers/paystack.provider.ts',
    'PaystackProvider',
  );
  const KorapayProvider = loadTsClass(
    'apps/api/src/modules/payments/providers/korapay.provider.ts',
    'KorapayProvider',
  );

  const runId = `sandbox-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}`;
  const paystack = await certifyPaystack(PaystackProvider);
  const korapay = await certifyKorapay(KorapayProvider);
  const refundLifecycle = await certifyRefundLifecycle(PaystackProvider, KorapayProvider);

  let overall = 'failed';
  if (paystack.status.startsWith('passed') && korapay.status.startsWith('passed')) {
    overall = 'passed';
  } else if (paystack.status.startsWith('passed') && korapay.status === 'blocked') {
    overall = 'partial';
  } else if (paystack.status === 'blocked' && korapay.status === 'blocked') {
    overall = 'blocked';
  }
  if (refundLifecycle.status === 'failed') {
    overall = 'failed';
  } else if (overall === 'passed' && refundLifecycle.status === 'blocked') {
    overall = 'partial';
  }

  const result = {
    runId,
    checkedAt: new Date().toISOString(),
    overall,
    paystack,
    korapay,
    refundLifecycle,
    constraints: {
      liveKeysRefused: true,
      checkoutNotCompleted: true,
      refundsNotCalled: !refundLifecycle.refundsCalled,
      secretsNotPrinted: true,
      renderNotDeployed: true,
    },
  };

  mkdirSync(resolve(root, '.tmp'), { recursive: true });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(jsonPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  writeFileSync(reportPath, renderReport(result), 'utf8');

  console.log(`Sandbox certification overall=${overall}`);
  console.log(`Paystack=${paystack.status} Korapay=${korapay.status}`);
  console.log(`Report: ${reportPath}`);
  console.log(`JSON: ${jsonPath}`);
  if (overall === 'failed' || overall === 'blocked') {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
