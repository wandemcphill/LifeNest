import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  Injectable: () => () => undefined,
  Optional: () => () => undefined,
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

const { PaystackProvider } = require('../src/modules/payments/providers/paystack.provider') as typeof import(
  '../src/modules/payments/providers/paystack.provider'
);
const { KorapayProvider } = require('../src/modules/payments/providers/korapay.provider') as typeof import(
  '../src/modules/payments/providers/korapay.provider'
);
const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);

const RAW_BODY = Buffer.from(
  JSON.stringify({
    event: 'charge.success',
    data: { reference: 'pay_ref_1', amount: 150000, currency: 'NGN', status: 'success' },
  }),
);

test('Paystack verifies modern Paystack-Signature with timestamp tolerance', () => {
  const provider = new PaystackProvider();
  const secret = 'whsec_test_signing_secret';
  const now = 1_700_000_000;
  const header = provider.createSignedHeader({
    payload: RAW_BODY,
    secret,
    timestampSeconds: now,
    keyId: 'whk_primary',
  });

  assert.equal(
    provider.verifyWebhookSignature({
      payload: RAW_BODY,
      signedHeader: header,
      secret,
      nowSeconds: now,
    }),
    true,
  );

  assert.equal(
    provider.verifyWebhookSignature({
      payload: RAW_BODY,
      signedHeader: header.replace('v1=whk_primary:', 'v1=whk_primary:deadbeef'),
      secret,
      nowSeconds: now,
    }),
    false,
  );

  assert.equal(
    provider.verifyWebhookSignature({
      payload: RAW_BODY,
      signedHeader: header,
      secret,
      nowSeconds: now + 301,
    }),
    false,
  );

  assert.equal(
    provider.verifyWebhookSignature({
      payload: RAW_BODY,
      signedHeader: header,
      secret,
      nowSeconds: now - 301,
    }),
    false,
  );
});

test('Paystack accepts any matching v1 signature when multiple are present', () => {
  const provider = new PaystackProvider();
  const secret = 'whsec_rotation_secret';
  const now = 1_700_000_100;
  const good = provider.createSignedHeader({
    payload: RAW_BODY,
    secret,
    timestampSeconds: now,
    keyId: 'whk_new',
  });
  const header = `t=${now},v1=whk_old:${'a'.repeat(128)},${good.slice(good.indexOf('v1='))}`;
  assert.equal(
    provider.verifyWebhookSignature({
      payload: RAW_BODY,
      signedHeader: header,
      secret,
      nowSeconds: now,
    }),
    true,
  );
});

test('Paystack legacy x-paystack-signature still verifies over raw body with API secret', () => {
  const provider = new PaystackProvider();
  const apiSecret = 'sk_test_legacy_api_secret';
  const legacy = createHmac('sha512', apiSecret).update(RAW_BODY).digest('hex');
  assert.equal(
    provider.verifyWebhookSignature({
      payload: RAW_BODY,
      signature: legacy,
      secret: apiSecret,
    }),
    true,
  );
  assert.equal(
    provider.verifyWebhookSignature({
      payload: RAW_BODY,
      signature: legacy,
      secret: 'whsec_must_not_work_for_legacy',
    }),
    false,
  );
  assert.equal(
    provider.verifyWebhookSignature({
      payload: RAW_BODY,
      signature: undefined as any,
      secret: apiSecret,
    }),
    false,
  );
});

test('PaymentService prefers Paystack-Signature and keeps legacy secret separation', () => {
  const previousWebhook = process.env.PAYSTACK_WEBHOOK_SECRET;
  const previousSecret = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_WEBHOOK_SECRET = 'whsec_service_secret';
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_service_secret';

  try {
    const payments = new PaymentService();
    const provider = new PaystackProvider();
    const now = Math.floor(Date.now() / 1000);
    const modern = provider.createSignedHeader({
      payload: RAW_BODY,
      secret: 'whsec_service_secret',
      timestampSeconds: now,
    });
    const modernResult = payments.verifyWebhookSignature({
      provider: 'paystack',
      payload: RAW_BODY,
      headers: { 'paystack-signature': modern },
    });
    assert.equal(modernResult.verified, true);
    assert.equal(modernResult.signatureHeader, 'paystack-signature');

    const legacy = createHmac('sha512', 'sk_test_service_secret').update(RAW_BODY).digest('hex');
    const legacyResult = payments.verifyWebhookSignature({
      provider: 'paystack',
      payload: RAW_BODY,
      headers: { 'x-paystack-signature': legacy },
    });
    assert.equal(legacyResult.verified, true);
    assert.equal(legacyResult.signatureHeader, 'x-paystack-signature');

    const missing = payments.verifyWebhookSignature({
      provider: 'paystack',
      payload: RAW_BODY,
      headers: {},
    });
    assert.equal(missing.verified, false);
    assert.equal(missing.reason, 'signature_missing');
  } finally {
    if (previousWebhook === undefined) delete process.env.PAYSTACK_WEBHOOK_SECRET;
    else process.env.PAYSTACK_WEBHOOK_SECRET = previousWebhook;
    if (previousSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previousSecret;
  }
});

test('Korapay HMAC is over JSON data only for raw Buffer and parsed object inputs', () => {
  const provider = new KorapayProvider();
  const secret = 'korapay_webhook_secret';
  const envelope = {
    event: 'charge.success',
    data: { reference: 'kora_1', amount: 5000, currency: 'NGN' },
  };
  const raw = Buffer.from(JSON.stringify(envelope));
  const dataOnly = JSON.stringify(envelope.data);
  const valid = createHmac('sha256', secret).update(dataOnly).digest('hex');
  const overFullBody = createHmac('sha256', secret).update(raw).digest('hex');

  assert.equal(
    provider.verifyWebhookSignature({ payload: raw, signature: valid, secret }),
    true,
  );
  assert.equal(
    provider.verifyWebhookSignature({ payload: envelope, signature: valid, secret }),
    true,
  );
  assert.equal(
    provider.verifyWebhookSignature({ payload: raw, signature: overFullBody, secret }),
    false,
  );
  assert.equal(
    provider.verifyWebhookSignature({
      payload: Buffer.from('{not-json'),
      signature: valid,
      secret,
    }),
    false,
  );
  assert.equal(
    provider.verifyWebhookSignature({
      payload: { event: 'charge.success' },
      signature: valid,
      secret,
    }),
    false,
  );
  assert.equal(
    provider.verifyWebhookSignature({ payload: raw, signature: undefined as any, secret }),
    false,
  );
  assert.equal(
    provider.verifyWebhookSignature({ payload: raw, signature: valid, secret: '' }),
    false,
  );
});

test('default webhook URLs always include a single /api prefix', () => {
  const previous =
    process.env.PAYMENT_WEBHOOK_BASE_URL ||
    process.env.PUBLIC_API_BASE_URL ||
    process.env.API_PUBLIC_URL;
  const previousPayment = process.env.PAYMENT_WEBHOOK_BASE_URL;
  const previousPublic = process.env.PUBLIC_API_BASE_URL;
  const previousApi = process.env.API_PUBLIC_URL;
  delete process.env.PUBLIC_API_BASE_URL;
  delete process.env.API_PUBLIC_URL;

  try {
    process.env.PAYMENT_WEBHOOK_BASE_URL = 'https://api.example.com';
    const payments = new PaymentService();
    const url = (payments as any).defaultWebhookUrl('korapay');
    assert.equal(url, 'https://api.example.com/api/payments/webhooks/korapay');

    process.env.PAYMENT_WEBHOOK_BASE_URL = 'https://api.example.com/api/';
    const again = (payments as any).defaultWebhookUrl('paystack');
    assert.equal(again, 'https://api.example.com/api/payments/webhooks/paystack');
  } finally {
    if (previousPayment === undefined) delete process.env.PAYMENT_WEBHOOK_BASE_URL;
    else process.env.PAYMENT_WEBHOOK_BASE_URL = previousPayment;
    if (previousPublic === undefined) delete process.env.PUBLIC_API_BASE_URL;
    else process.env.PUBLIC_API_BASE_URL = previousPublic;
    if (previousApi === undefined) delete process.env.API_PUBLIC_URL;
    else process.env.API_PUBLIC_URL = previousApi;
    void previous;
  }
});
