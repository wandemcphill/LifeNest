import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { loadPaymentsRuntime } from './payments-runtime-utils.mjs';

const { PaymentService, PaystackProvider, KorapayProvider } = loadPaymentsRuntime();

const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
    async text() {
      return JSON.stringify(body);
    },
  };
}

function signedWebhook(provider, payload, secret) {
  const rawPayload = JSON.stringify(payload);
  const signedPayload =
    provider === 'korapay' ? JSON.stringify(payload.data || payload) : rawPayload;
  const algorithm = provider === 'korapay' ? 'sha256' : 'sha512';
  const signature = createHmac(algorithm, secret).update(signedPayload).digest('hex');
  const signatureHeader =
    provider === 'korapay' ? 'x-kora-signature' : 'x-paystack-signature';

  return {
    rawPayload,
    headers: {
      [signatureHeader]: signature,
    },
  };
}

test('Paystack refund mapping preserves raw body and exposes normalized refund fields', async () => {
  const calls = [];
  const provider = new PaystackProvider({
    secretKey: 'sk_test_paystack_unit',
    baseUrl: 'https://paystack.unit.test',
    fetch: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(String(init.body || '{}')) });
      return jsonResponse({
        status: true,
        message: 'Refund has been queued',
        data: {
          status: 'success',
          refund_code: 'RFND_paystack_1',
          amount: 123456,
          currency: 'NGN',
          transaction: {
            reference: 'LN-PAYSTACK-REFUND',
          },
        },
      });
    },
  });

  const result = await provider.createRefund({
    transaction: 'LN-PAYSTACK-REFUND',
    amount: 1234.56,
    currency: 'ngn',
    customerNote: 'Patient requested refund',
    merchantNote: 'Sandbox refund mapping test',
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://paystack.unit.test/refund');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer sk_test_paystack_unit');
  assert.equal(calls[0].body.transaction, 'LN-PAYSTACK-REFUND');
  assert.equal(calls[0].body.amount, 123456);
  assert.equal(calls[0].body.currency, 'NGN');
  assert.equal(result.status, true);
  assert.equal(result.provider, 'paystack');
  assert.equal(result.refundStatus, 'success');
  assert.equal(result.providerReference, 'RFND_paystack_1');
  assert.equal(result.transactionReference, 'LN-PAYSTACK-REFUND');
  assert.equal(result.amount, 1234.56);
  assert.equal(result.currency, 'NGN');
});

test('Korapay refund mapping sends payment_reference and exposes normalized refund fields', async () => {
  const calls = [];
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay_unit',
    baseUrl: 'https://korapay.unit.test/merchant',
    fetch: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(String(init.body || '{}')) });
      return jsonResponse({
        status: true,
        message: 'Refund initiated',
        data: {
          status: 'success',
          reference: 'RFND-kora-1',
          payment_reference: 'LN-KORA-REFUND',
          amount: 2500,
          currency: 'NGN',
        },
      });
    },
  });

  const result = await provider.createRefund({
    transaction: 'LN-KORA-REFUND',
    amount: 2500,
    currency: 'NGN',
    reference: 'RFND-kora-1',
    reason: 'Sandbox refund mapping test',
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://korapay.unit.test/merchant/api/v1/refunds/initiate');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer sk_test_korapay_unit');
  assert.equal(calls[0].body.payment_reference, 'LN-KORA-REFUND');
  assert.equal(calls[0].body.amount, 2500);
  assert.equal(calls[0].body.reference, 'RFND-kora-1');
  assert.equal(result.status, true);
  assert.equal(result.provider, 'korapay');
  assert.equal(result.refundStatus, 'success');
  assert.equal(result.providerReference, 'RFND-kora-1');
  assert.equal(result.transactionReference, 'LN-KORA-REFUND');
  assert.equal(result.amount, 2500);
  assert.equal(result.currency, 'NGN');

  await provider.createRefund({
    transaction: 'LN-KORA-REFUND-GENERATED',
    amount: 1500,
    currency: 'NGN',
  });
  assert.match(calls[1].body.reference, /^LN-RFND-[A-F0-9]{12}$/);
});

test('Paystack and Korapay webhook signatures verify with raw provider bodies', () => {
  const payments = new PaymentService();
  const paystackSecret = 'paystack_unit_webhook_secret';
  const paystackPayload = {
    event: 'charge.success',
    data: {
      reference: 'LN-PAYSTACK-SIGNATURE',
      status: 'success',
    },
  };
  const paystackSigned = signedWebhook('paystack', paystackPayload, paystackSecret);

  assert.equal(
    payments.verifyWebhookSignature({
      provider: 'paystack',
      payload: paystackSigned.rawPayload,
      headers: paystackSigned.headers,
      secret: paystackSecret,
    }).verified,
    true,
  );

  const korapaySecret = 'korapay_unit_webhook_secret';
  const korapayPayload = {
    event: 'charge.success',
    data: {
      reference: 'LN-KORA-SIGNATURE',
      status: 'success',
    },
  };
  const korapaySigned = signedWebhook('korapay', korapayPayload, korapaySecret);
  const korapayVerification = payments.verifyWebhookSignature({
    provider: 'korapay',
    payload: korapaySigned.rawPayload,
    headers: korapaySigned.headers,
    secret: korapaySecret,
  });

  assert.equal(korapayVerification.verified, true);
  assert.equal(korapayVerification.signatureHeader, 'x-kora-signature');
});

test('duplicate webhook replay is suppressed after first accepted event', async () => {
  const payments = new PaymentService();
  const secret = 'paystack_duplicate_secret';
  const payload = {
    event: 'charge.success',
    data: {
      reference: 'LN-DUP-SUPPRESS',
      status: 'success',
    },
  };
  const signed = signedWebhook('paystack', payload, secret);

  payments.initializePayment({
    provider: 'paystack',
    amount: 4500,
    currency: 'NGN',
    reference: 'LN-DUP-SUPPRESS',
    purpose: 'consultation',
  });

  const first = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-dup-suppress',
    payload,
    rawPayload: signed.rawPayload,
    headers: signed.headers,
    secret,
  });
  const second = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-dup-suppress',
    payload,
    rawPayload: signed.rawPayload,
    headers: signed.headers,
    secret,
  });

  assert.equal(first.accepted, true);
  assert.equal(first.duplicate, false);
  assert.equal(second.accepted, false);
  assert.equal(second.duplicate, true);
  assert.equal(second.receipt?.duplicateCount, 1);
  assert.equal(payments.getTransaction('LN-DUP-SUPPRESS')?.status, 'paid');
});

test('same-reference provider events synthesize distinct webhook ids by event and status', async () => {
  const payments = new PaymentService();

  payments.initializePayment({
    provider: 'paystack',
    amount: 4500,
    currency: 'NGN',
    reference: 'LN-SAME-REFERENCE-EVENTS',
    purpose: 'consultation',
  });

  const failed = await payments.processWebhook({
    provider: 'paystack',
    payload: {
      event: 'charge.failed',
      data: {
        reference: 'LN-SAME-REFERENCE-EVENTS',
        status: 'failed',
      },
    },
  });
  const paid = await payments.processWebhook({
    provider: 'paystack',
    payload: {
      event: 'charge.success',
      data: {
        reference: 'LN-SAME-REFERENCE-EVENTS',
        status: 'success',
      },
    },
  });

  assert.equal(failed.accepted, true);
  assert.equal(paid.accepted, true);
  assert.equal(paid.duplicate, false);
  assert.equal(payments.getTransaction('LN-SAME-REFERENCE-EVENTS')?.status, 'paid');
});

test('terminal refund and reversal webhooks cannot be resurrected by late paid events', async () => {
  const payments = new PaymentService();

  payments.initializePayment({
    provider: 'korapay',
    amount: 3200,
    currency: 'NGN',
    reference: 'LN-REFUND-BEFORE-PAID',
    purpose: 'consultation',
  });
  await payments.processWebhook({
    provider: 'korapay',
    payload: {
      event: 'refund.success',
      data: {
        reference: 'RFND-before-paid',
        payment_reference: 'LN-REFUND-BEFORE-PAID',
        status: 'success',
      },
    },
  });
  await payments.processWebhook({
    provider: 'korapay',
    payload: {
      event: 'charge.success',
      data: {
        reference: 'LN-REFUND-BEFORE-PAID',
        status: 'success',
      },
    },
  });
  assert.equal(payments.getTransaction('LN-REFUND-BEFORE-PAID')?.status, 'refunded');

  payments.initializePayment({
    provider: 'paystack',
    amount: 7000,
    currency: 'NGN',
    reference: 'LN-REVERSAL-BEFORE-PAID',
    purpose: 'consultation',
  });
  await payments.processWebhook({
    provider: 'paystack',
    payload: {
      event: 'charge.dispute.create',
      data: {
        id: 'dispute-before-paid',
        status: 'pending',
        transaction: {
          reference: 'LN-REVERSAL-BEFORE-PAID',
        },
      },
    },
  });
  await payments.processWebhook({
    provider: 'paystack',
    payload: {
      event: 'charge.success',
      data: {
        reference: 'LN-REVERSAL-BEFORE-PAID',
        status: 'success',
      },
    },
  });
  assert.equal(payments.getTransaction('LN-REVERSAL-BEFORE-PAID')?.status, 'reversed');
});

test('protected accounting runs once for new paid event ids and retries interrupted same-event claims', async () => {
  const payments = new PaymentService();
  let settlementCalls = 0;
  payments.registerProtectedSettlementHandler(async () => {
    settlementCalls += 1;
    return {
      kind: 'protected_settlement',
      settlementCalls,
    };
  });

  payments.initializePayment({
    provider: 'paystack',
    amount: 12000,
    currency: 'NGN',
    reference: 'LN-PROTECTED-SINGLE-SETTLE',
    purpose: 'order',
    metadata: {
      protectedTransactionId: 'escrow-single-settle',
    },
  });
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-protected-paid-1',
    reference: 'LN-PROTECTED-SINGLE-SETTLE',
    status: 'success',
    payload: {},
  });
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-protected-paid-2',
    reference: 'LN-PROTECTED-SINGLE-SETTLE',
    status: 'success',
    payload: {},
  });
  assert.equal(settlementCalls, 1);

  const retryPayments = new PaymentService();
  let retryCalls = 0;
  retryPayments.registerProtectedSettlementHandler(async () => {
    retryCalls += 1;
    if (retryCalls === 1) {
      throw new Error('transient protected settlement failure');
    }
    return {
      kind: 'protected_settlement_retry',
      retryCalls,
    };
  });
  retryPayments.initializePayment({
    provider: 'paystack',
    amount: 12000,
    currency: 'NGN',
    reference: 'LN-PROTECTED-RETRY-SETTLE',
    purpose: 'order',
    metadata: {
      protectedTransactionId: 'escrow-retry-settle',
    },
  });
  await assert.rejects(
    retryPayments.processWebhook({
      provider: 'paystack',
      eventId: 'evt-protected-retry-paid',
      reference: 'LN-PROTECTED-RETRY-SETTLE',
      status: 'success',
      payload: {},
    }),
    /transient protected settlement failure/,
  );
  const replay = await retryPayments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-protected-retry-paid',
    reference: 'LN-PROTECTED-RETRY-SETTLE',
    status: 'success',
    payload: {},
  });
  assert.equal(replay.accepted, true);
  assert.equal(retryCalls, 2);
});

test('refund and chargeback webhooks map to terminal payment states without regression', async () => {
  const payments = new PaymentService();
  const korapaySecret = 'korapay_refund_secret';
  const refundReference = 'LN-KORA-CAMEL-REFUND';

  payments.initializePayment({
    provider: 'korapay',
    amount: 3200,
    currency: 'NGN',
    reference: refundReference,
    purpose: 'consultation',
  });

  const paidPayload = {
    event: 'charge.success',
    data: {
      reference: refundReference,
      status: 'success',
    },
  };
  const signedPaid = signedWebhook('korapay', paidPayload, korapaySecret);
  await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-kora-camel-paid',
    payload: paidPayload,
    rawPayload: signedPaid.rawPayload,
    headers: signedPaid.headers,
    secret: korapaySecret,
  });

  const refundPayload = {
    event: 'refund.success',
    data: {
      reference: 'RFND-kora-camel',
      paymentReference: refundReference,
      status: 'success',
    },
  };
  const signedRefund = signedWebhook('korapay', refundPayload, korapaySecret);
  await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-kora-camel-refund',
    payload: refundPayload,
    rawPayload: signedRefund.rawPayload,
    headers: signedRefund.headers,
    secret: korapaySecret,
  });

  assert.equal(payments.getTransaction(refundReference)?.status, 'refunded');

  const paystackSecret = 'paystack_dispute_secret';
  const reversalReference = 'LN-PAYSTACK-CHARGE-REVERSAL';
  payments.initializePayment({
    provider: 'paystack',
    amount: 7000,
    currency: 'NGN',
    reference: reversalReference,
    purpose: 'consultation',
  });
  const paystackPaidPayload = {
    event: 'charge.success',
    data: {
      reference: reversalReference,
      status: 'success',
    },
  };
  const signedPaystackPaid = signedWebhook('paystack', paystackPaidPayload, paystackSecret);
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-paystack-charge-paid',
    payload: paystackPaidPayload,
    rawPayload: signedPaystackPaid.rawPayload,
    headers: signedPaystackPaid.headers,
    secret: paystackSecret,
  });

  const disputePayload = {
    event: 'charge.dispute.create',
    data: {
      id: 'dispute-charge-1',
      status: 'pending',
      charge: {
        reference: reversalReference,
      },
    },
  };
  const signedDispute = signedWebhook('paystack', disputePayload, paystackSecret);
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-paystack-charge-dispute',
    payload: disputePayload,
    rawPayload: signedDispute.rawPayload,
    headers: signedDispute.headers,
    secret: paystackSecret,
  });
  const latePaid = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-paystack-late-paid',
    payload: paystackPaidPayload,
    rawPayload: signedPaystackPaid.rawPayload,
    headers: signedPaystackPaid.headers,
    secret: paystackSecret,
  });

  assert.equal(payments.getTransaction(reversalReference)?.status, 'reversed');
  assert.equal(latePaid.transaction?.status, 'reversed');
});

let failed = 0;

for (const { name, fn } of tests) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}

if (failed > 0) {
  console.error(`\nPayments unit tests failed: ${failed}/${tests.length}`);
  process.exit(1);
}

console.log(`\nPayments unit tests passed: ${tests.length}/${tests.length}`);

