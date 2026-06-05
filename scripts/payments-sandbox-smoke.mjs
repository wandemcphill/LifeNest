import { createHmac } from 'node:crypto';
import { loadPaymentsRuntime } from './payments-runtime-utils.mjs';

const results = [];
const notes = [];

function env(name, fallback) {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

function requiredEnv(name) {
  const value = env(name);
  if (!value) {
    throw new Error(`${name} is required for payments sandbox smoke.`);
  }
  return value;
}

function assertSandboxCredential(name, value) {
  if (/live/i.test(value) || /^sk_live_/i.test(value) || /^pk_live_/i.test(value)) {
    throw new Error(`${name} appears to be a live credential. Use sandbox/test credentials only.`);
  }

  if (!/(test|sandbox)/i.test(value)) {
    throw new Error(
      `${name} must visibly contain "test" or "sandbox" so this smoke cannot run with live keys.`,
    );
  }
}

function providerConfig() {
  const provider = (env('PAYMENTS_SANDBOX_PROVIDER') || inferSandboxProvider()).toLowerCase();
  if (provider !== 'paystack' && provider !== 'korapay') {
    throw new Error('PAYMENTS_SANDBOX_PROVIDER must be paystack or korapay.');
  }

  if (provider === 'paystack') {
    const secretKey = requiredEnv('PAYSTACK_SECRET_KEY');
    assertSandboxCredential('PAYSTACK_SECRET_KEY', secretKey);
    const webhookSecret = env('PAYSTACK_WEBHOOK_SECRET', secretKey);
    assertSandboxCredential('PAYSTACK_WEBHOOK_SECRET/PAYSTACK_SECRET_KEY', webhookSecret);
    return {
      provider,
      secretKey,
      webhookSecret,
      baseUrl: env('PAYSTACK_BASE_URL', 'https://api.paystack.co').replace(/\/+$/, ''),
    };
  }

  const secretKey = env('KORAPAY_SECRET_KEY') || env('KORA_SECRET_KEY');
  if (!secretKey) {
    throw new Error('KORAPAY_SECRET_KEY or KORA_SECRET_KEY is required for Korapay sandbox smoke.');
  }
  assertSandboxCredential('KORAPAY_SECRET_KEY/KORA_SECRET_KEY', secretKey);
  const webhookSecret = env('KORAPAY_WEBHOOK_SECRET', secretKey);
  assertSandboxCredential('KORAPAY_WEBHOOK_SECRET/KORAPAY_SECRET_KEY', webhookSecret);

  return {
    provider,
    secretKey,
    webhookSecret,
    baseUrl: env('KORAPAY_BASE_URL', 'https://api.korapay.com/merchant').replace(/\/+$/, ''),
  };
}

function inferSandboxProvider() {
  const hasPaystack = Boolean(env('PAYSTACK_SECRET_KEY'));
  const hasKorapay = Boolean(env('KORAPAY_SECRET_KEY') || env('KORA_SECRET_KEY'));

  if (hasPaystack && !hasKorapay) {
    return 'paystack';
  }

  if (hasKorapay && !hasPaystack) {
    return 'korapay';
  }

  throw new Error(
    'PAYMENTS_SANDBOX_PROVIDER is required unless exactly one provider sandbox key is configured.',
  );
}

async function requestJson(url, init) {
  const response = await fetch(url, init);
  const text = await response.text();
  let body = {};

  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }

  if (!response.ok) {
    throw new Error(`${init.method || 'GET'} ${url} failed (${response.status}): ${text}`);
  }

  return { response, body };
}

async function initializeSandboxTransaction(config, input) {
  if (config.provider === 'paystack') {
    const requestBody = {
      amount: Math.round(input.amount * 100),
      email: input.email,
      currency: input.currency,
      reference: input.reference,
      ...(input.callbackUrl ? { callback_url: input.callbackUrl } : {}),
      metadata: JSON.stringify(input.metadata || {}),
    };
    const { body } = await requestJson(`${config.baseUrl}/transaction/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });
    const data = body.data || {};
    if (!body.status || !data.authorization_url) {
      throw new Error(`Paystack initialize returned no authorization URL: ${JSON.stringify(body)}`);
    }
    return {
      authorizationUrl: data.authorization_url,
      providerReference: data.reference || input.reference,
      raw: body,
    };
  }

  const requestBody = {
    amount: Math.round(input.amount * 100) / 100,
    currency: input.currency,
    reference: input.reference,
    ...(input.callbackUrl ? { redirect_url: input.callbackUrl } : {}),
    ...(input.webhookUrl ? { notification_url: input.webhookUrl } : {}),
    metadata: input.metadata || {},
    customer: {
      email: input.email,
    },
  };
  const { body } = await requestJson(`${config.baseUrl}/api/v1/charges/initialize`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });
  const data = body.data || {};
  if (!body.status || !data.checkout_url) {
    throw new Error(`Korapay initialize returned no checkout URL: ${JSON.stringify(body)}`);
  }
  return {
    authorizationUrl: data.checkout_url,
    providerReference: data.reference || input.reference,
    raw: body,
  };
}

async function verifySandboxTransaction(config, reference) {
  const endpoint =
    config.provider === 'paystack'
      ? `${config.baseUrl}/transaction/verify/${encodeURIComponent(reference)}`
      : `${config.baseUrl}/api/v1/charges/${encodeURIComponent(reference)}`;
  const { body } = await requestJson(endpoint, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${config.secretKey}`,
      'Content-Type': 'application/json',
    },
  });

  return body;
}

function signedWebhook(provider, payload, secret) {
  const rawPayload = JSON.stringify(payload);
  const signedPayload =
    provider === 'korapay' ? JSON.stringify(payload.data || payload) : rawPayload;
  const signature = createHmac(provider === 'korapay' ? 'sha256' : 'sha512', secret)
    .update(signedPayload)
    .digest('hex');
  const signatureHeader =
    provider === 'korapay' ? 'x-korapay-signature' : 'x-paystack-signature';

  return {
    rawPayload,
    headers: {
      [signatureHeader]: signature,
    },
  };
}

function paidPayload(provider, reference) {
  return {
    event: 'charge.success',
    data: {
      reference,
      status: 'success',
      ...(provider === 'korapay' ? { payment_reference: reference } : {}),
    },
  };
}

function refundPayload(provider, reference) {
  if (provider === 'korapay') {
    return {
      event: 'refund.success',
      data: {
        reference: `RFND-${reference}`,
        payment_reference: reference,
        status: 'success',
      },
    };
  }

  return {
    event: 'refund.success',
    data: {
      reference: `RFND-${reference}`,
      status: 'success',
      transaction: {
        reference,
      },
    },
  };
}

function reversalPayload(provider, reference) {
  if (provider === 'korapay') {
    return {
      event: 'chargeback.success',
      data: {
        reference: `CHB-${reference}`,
        payment_reference: reference,
        status: 'success',
      },
    };
  }

  return {
    event: 'charge.dispute.create',
    data: {
      id: `DSP-${reference}`,
      status: 'pending',
      charge: {
        reference,
      },
    },
  };
}

async function runStep(name, fn) {
  try {
    const detail = await fn();
    if (detail?.skip) {
      results.push({ name, status: 'SKIP', detail: detail.reason });
      return detail;
    }
    results.push({ name, status: 'PASS', detail });
    return detail;
  } catch (error) {
    results.push({ name, status: 'FAIL', detail: error instanceof Error ? error.message : String(error) });
    return undefined;
  }
}

function printSummaryAndNotes() {
  console.log('\n## PAYMENTS SANDBOX SMOKE SUMMARY');
  for (const result of results) {
    const detail = result.detail ? ` ${JSON.stringify(result.detail)}` : '';
    console.log(`${result.status} ${result.name}${detail}`);
  }

  console.log('\n## NOTES');
  console.log('Required env: PAYMENTS_SANDBOX_PROVIDER, PAYMENTS_SANDBOX_EMAIL, provider test secret key.');
  console.log('Optional env: PAYMENTS_SANDBOX_AMOUNT, PAYMENTS_SANDBOX_CURRENCY, PAYMENTS_SANDBOX_CALLBACK_URL, PAYMENTS_SANDBOX_WEBHOOK_URL.');
  console.log('Optional refund endpoint env: PAYMENTS_SANDBOX_REFUND_TRANSACTION, PAYMENTS_SANDBOX_REFUND_AMOUNT, PAYMENTS_SANDBOX_REFUND_REFERENCE.');
  for (const note of notes) {
    console.log(`- ${note}`);
  }
}

const config = await runStep('environment', async () => providerConfig());
if (!config) {
  printSummaryAndNotes();
  process.exit(1);
}
let context;

const amount = Number(env('PAYMENTS_SANDBOX_AMOUNT', '100'));
const currency = env('PAYMENTS_SANDBOX_CURRENCY', 'NGN').toUpperCase();
const email = requiredEnv('PAYMENTS_SANDBOX_EMAIL');
const reference = `LN-SMOKE-${config.provider.toUpperCase()}-${Date.now()}`;
const callbackUrl = env('PAYMENTS_SANDBOX_CALLBACK_URL', 'https://example.test/payments/callback');
const webhookUrl = env('PAYMENTS_SANDBOX_WEBHOOK_URL', 'https://example.test/payments/webhook');

context = { amount, currency, email, reference, callbackUrl, webhookUrl };

await runStep('initialize sandbox transaction', async () => {
  if (!config || !context) {
    throw new Error('environment failed');
  }
  const initialized = await initializeSandboxTransaction(config, {
    ...context,
    metadata: {
      smoke: true,
      provider: config.provider,
    },
  });
  context.initialized = initialized;
  return {
    providerReference: initialized.providerReference,
    authorizationUrl: initialized.authorizationUrl,
  };
});

await runStep('verify sandbox transaction', async () => {
  if (!config || !context) {
    throw new Error('environment failed');
  }
  const verified = await verifySandboxTransaction(config, context.reference);
  context.verified = verified;
  return {
    providerStatus: verified.status,
    transactionStatus: verified.data?.status || verified.data?.transaction_status,
  };
});

await runStep('signed webhook replay and duplicate suppression', async () => {
  if (!config || !context) {
    throw new Error('environment failed');
  }
  const { PaymentService } = loadPaymentsRuntime();
  const payments = new PaymentService();
  context.payments = payments;

  const protectedRef = `${context.reference}-ESCROW`;
  const consultationRef = `${context.reference}-CONSULT`;
  const reversalRef = `${context.reference}-REVERSAL`;
  context.refs = {
    wallet: context.reference,
    protected: protectedRef,
    consultation: consultationRef,
    reversal: reversalRef,
  };
  let protectedSettlementCount = 0;
  payments.registerProtectedSettlementHandler(async (transaction) => {
    protectedSettlementCount += 1;
    return {
      kind: 'protected_smoke_settlement',
      transactionReference: transaction.reference,
      protectedSettlementCount,
    };
  });
  payments.registerProtectedReversalHandler(async (transaction, status) => ({
    kind: 'protected_smoke_reversal',
    transactionReference: transaction.reference,
    status,
  }));

  payments.initializePayment({
    provider: config.provider,
    amount: context.amount,
    currency: context.currency,
    reference: context.reference,
    purpose: 'wallet_topup',
    recipientType: 'customer',
    recipientId: 'sandbox-smoke-patient',
  });
  payments.initializePayment({
    provider: config.provider,
    amount: context.amount,
    currency: context.currency,
    reference: consultationRef,
    purpose: 'consultation',
    recipientType: 'professional',
    recipientId: 'sandbox-smoke-provider',
  });
  payments.initializePayment({
    provider: config.provider,
    amount: context.amount,
    currency: context.currency,
    reference: protectedRef,
    purpose: 'order',
    metadata: {
      protectedTransactionId: 'sandbox-smoke-escrow',
    },
  });

  for (const reference of [context.reference, consultationRef, protectedRef]) {
    const payload = paidPayload(config.provider, reference);
    const signed = signedWebhook(config.provider, payload, config.webhookSecret);
    const result = await payments.processWebhook({
      provider: config.provider,
      eventId: `evt-${reference}-paid`,
      payload,
      rawPayload: signed.rawPayload,
      headers: signed.headers,
      secret: config.webhookSecret,
    });
    if (!result.accepted || result.transaction?.status !== 'paid') {
      throw new Error(`paid webhook failed for ${reference}`);
    }
  }

  const replayPayload = paidPayload(config.provider, context.reference);
  const replaySigned = signedWebhook(config.provider, replayPayload, config.webhookSecret);
  const replay = await payments.processWebhook({
    provider: config.provider,
    eventId: `evt-${context.reference}-paid`,
    payload: replayPayload,
    rawPayload: replaySigned.rawPayload,
    headers: replaySigned.headers,
    secret: config.webhookSecret,
  });
  if (!replay.duplicate || replay.accepted) {
    throw new Error('duplicate paid webhook was not suppressed');
  }

  if (protectedSettlementCount !== 1) {
    throw new Error(`protected settlement handler called ${protectedSettlementCount} times`);
  }

  payments.initializePayment({
    provider: config.provider,
    amount: context.amount,
    currency: context.currency,
    reference: reversalRef,
    purpose: 'consultation',
    recipientType: 'professional',
    recipientId: 'sandbox-smoke-reversal-provider',
  });
  const reversalPaidPayload = paidPayload(config.provider, reversalRef);
  const reversalPaidSigned = signedWebhook(config.provider, reversalPaidPayload, config.webhookSecret);
  await payments.processWebhook({
    provider: config.provider,
    eventId: `evt-${reversalRef}-paid`,
    payload: reversalPaidPayload,
    rawPayload: reversalPaidSigned.rawPayload,
    headers: reversalPaidSigned.headers,
    secret: config.webhookSecret,
  });

  return {
    duplicateSuppressed: replay.duplicate,
    walletStatus: payments.getTransaction(context.reference)?.status,
    consultationStatus: payments.getTransaction(consultationRef)?.status,
    protectedStatus: payments.getTransaction(protectedRef)?.status,
  };
});

await runStep('refund and reversal webhook mapping', async () => {
  if (!config || !context?.payments || !context.refs) {
    throw new Error('webhook replay step failed');
  }
  const payments = context.payments;
  const refund = refundPayload(config.provider, context.refs.wallet);
  const signedRefund = signedWebhook(config.provider, refund, config.webhookSecret);
  const refundResult = await payments.processWebhook({
    provider: config.provider,
    eventId: `evt-${context.refs.wallet}-refund`,
    payload: refund,
    rawPayload: signedRefund.rawPayload,
    headers: signedRefund.headers,
    secret: config.webhookSecret,
  });
  const reversal = reversalPayload(config.provider, context.refs.reversal);
  const signedReversal = signedWebhook(config.provider, reversal, config.webhookSecret);
  const reversalResult = await payments.processWebhook({
    provider: config.provider,
    eventId: `evt-${context.refs.reversal}-reversal`,
    payload: reversal,
    rawPayload: signedReversal.rawPayload,
    headers: signedReversal.headers,
    secret: config.webhookSecret,
  });

  if (payments.getTransaction(context.refs.wallet)?.status !== 'refunded') {
    throw new Error('refund webhook did not map to refunded original transaction');
  }
  if (payments.getTransaction(context.refs.reversal)?.status !== 'reversed') {
    throw new Error('reversal webhook did not map to reversed original transaction');
  }

  return {
    refundAccepted: refundResult.accepted,
    reversalAccepted: reversalResult.accepted,
    refundStatus: payments.getTransaction(context.refs.wallet)?.status,
    reversalStatus: payments.getTransaction(context.refs.reversal)?.status,
  };
});

await runStep('reconciliation', async () => {
  if (!config || !context?.payments || !context.refs) {
    throw new Error('webhook mapping step failed');
  }
  const payments = context.payments;
  const report = payments.createReconciliationReport({
    provider: config.provider,
    providerRecords: [
      {
        provider: config.provider,
        reference: context.refs.wallet,
        amount: context.amount,
        currency: context.currency,
        status: 'refunded',
      },
      {
        provider: config.provider,
        reference: context.refs.consultation,
        amount: context.amount,
        currency: context.currency,
        status: 'paid',
      },
      {
        provider: config.provider,
        reference: context.refs.protected,
        amount: context.amount,
        currency: context.currency,
        status: 'paid',
      },
      {
        provider: config.provider,
        reference: context.refs.reversal,
        amount: context.amount,
        currency: context.currency,
        status: 'reversed',
      },
    ],
  });

  if (
    report.mismatches.length > 0 ||
    report.missingProviderRecords.length > 0 ||
    report.unmatchedProviderRecords.length > 0
  ) {
    throw new Error(`reconciliation drift detected: ${JSON.stringify(report)}`);
  }

  return {
    reportId: report.id,
    transactionCount: report.transactionCount,
    mismatchCount: report.mismatches.length,
  };
});

await runStep('optional provider refund endpoint mapping', async () => {
  if (!config || !context) {
    throw new Error('environment failed');
  }
  const refundTransaction = env('PAYMENTS_SANDBOX_REFUND_TRANSACTION');
  if (!refundTransaction) {
    notes.push(
      'Provider refund endpoint execution skipped because PAYMENTS_SANDBOX_REFUND_TRANSACTION is not set. Refund/reversal mapping was validated with signed sandbox webhooks to avoid money movement.',
    );
    return {
      skip: true,
      reason: 'PAYMENTS_SANDBOX_REFUND_TRANSACTION not set',
    };
  }

  const refundReference = env(
    'PAYMENTS_SANDBOX_REFUND_REFERENCE',
    `RFND-SMOKE-${config.provider.toUpperCase()}-${Date.now()}`,
  );
  const amount = Number(env('PAYMENTS_SANDBOX_REFUND_AMOUNT', String(context.amount)));

  if (config.provider === 'paystack') {
    const { PaystackProvider } = loadPaymentsRuntime();
    const provider = new PaystackProvider({
      secretKey: config.secretKey,
      baseUrl: config.baseUrl,
    });
    const mapped = await provider.createRefund({
      transaction: refundTransaction,
      amount,
      currency: context.currency,
      merchantNote: 'LifeNest sandbox smoke refund mapping',
    });
    return {
      provider: mapped.provider,
      refundStatus: mapped.refundStatus,
      transactionReference: mapped.transactionReference,
      providerReference: mapped.providerReference,
    };
  }

  const { KorapayProvider } = loadPaymentsRuntime();
  const provider = new KorapayProvider({
    secretKey: config.secretKey,
    baseUrl: config.baseUrl,
  });
  const mapped = await provider.createRefund({
    transaction: refundTransaction,
    amount,
    currency: context.currency,
    reference: refundReference,
    reason: 'LifeNest sandbox smoke refund mapping',
  });
  return {
    provider: mapped.provider,
    refundStatus: mapped.refundStatus,
    transactionReference: mapped.transactionReference,
    providerReference: mapped.providerReference,
  };
});

const failed = results.filter((result) => result.status === 'FAIL');

printSummaryAndNotes();

if (failed.length > 0) {
  process.exit(1);
}

