import assert from 'node:assert/strict';
import test from 'node:test';
import { KorapayProvider } from '../src/modules/payments/providers/korapay.provider';

function mockFetch(handler: (url: string, init: any) => Promise<any>) {
  return handler as any;
}

test('Korapay fetchRefund returns a successful lookup payload', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async (url) => {
      assert.match(url, /\/api\/v1\/refunds\/LN-REFUND-OK$/);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: true,
          message: 'Refund details retrieved successfully',
          data: {
            amount: '2000.00',
            status: 'success',
            currency: 'NGN',
            reference: 'LN-REFUND-OK',
            payment_reference: 'LN-PAY-1',
            reason: 'customer request',
          },
        }),
        text: async () => '',
      };
    }),
  });
  const result = await provider.fetchRefund({ reference: 'LN-REFUND-OK' });
  assert.equal((result.data as any).status, 'success');
  assert.equal((result.data as any).reference, 'LN-REFUND-OK');
});

test('Korapay fetchRefund handles processing status', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: true,
        data: {
          status: 'processing',
          reference: 'LN-REFUND-PROC',
          currency: 'NGN',
          amount: '100.00',
          payment_reference: 'LN-PAY-2',
        },
      }),
      text: async () => '',
    })),
  });
  const result = await provider.fetchRefund({ reference: 'LN-REFUND-PROC' });
  assert.equal((result.data as any).status, 'processing');
});

test('Korapay fetchRefund handles failed status', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: true,
        data: {
          status: 'failed',
          reference: 'LN-REFUND-FAIL',
          currency: 'NGN',
          amount: '100.00',
          payment_reference: 'LN-PAY-3',
        },
      }),
      text: async () => '',
    })),
  });
  const result = await provider.fetchRefund({ reference: 'LN-REFUND-FAIL' });
  assert.equal((result.data as any).status, 'failed');
});

test('Korapay fetchRefund treats 404 as authoritative not-found', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async () => ({
      ok: false,
      status: 404,
      json: async () => ({ status: false, message: 'Refund not found', data: null }),
      text: async () => 'Refund not found',
    })),
  });
  await assert.rejects(
    () => provider.fetchRefund({ reference: 'LN-REFUND-MISSING' }),
    /not found/i,
  );
});

test('Korapay fetchRefund treats status:false not-found message as authoritative', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ status: false, message: 'Refund not found', data: null }),
      text: async () => '',
    })),
  });
  await assert.rejects(
    () => provider.fetchRefund({ reference: 'LN-REFUND-MISSING-2' }),
    /not found/i,
  );
});

test('Korapay fetchRefund does not treat network timeout as not-found', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async () => {
      throw new Error('network timeout');
    }),
  });
  await assert.rejects(
    () => provider.fetchRefund({ reference: 'LN-REFUND-TIMEOUT' }),
    /network error/i,
  );
});

test('Korapay fetchRefund fails closed on authentication errors', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ status: false, message: 'Unauthorized' }),
      text: async () => 'Unauthorized',
    })),
  });
  await assert.rejects(
    () => provider.fetchRefund({ reference: 'LN-REFUND-AUTH' }),
    /authentication failed/i,
  );
});

test('Korapay fetchRefund fails closed on invalid JSON', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error('bad json');
      },
      text: async () => '{',
    })),
  });
  await assert.rejects(
    () => provider.fetchRefund({ reference: 'LN-REFUND-BADJSON' }),
    /invalid JSON/i,
  );
});

test('Korapay fetchRefund rejects mismatched reference', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: true,
        data: {
          status: 'success',
          reference: 'LN-REFUND-OTHER',
          currency: 'NGN',
          amount: '50.00',
          payment_reference: 'LN-PAY',
        },
      }),
      text: async () => '',
    })),
  });
  await assert.rejects(
    () => provider.fetchRefund({ reference: 'LN-REFUND-REQ' }),
    /reference mismatch/i,
  );
});

test('Korapay fetchRefund rejects unknown status', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_korapay',
    fetch: mockFetch(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: true,
        data: {
          status: 'weird-state',
          reference: 'LN-REFUND-UNK',
          currency: 'NGN',
          amount: '50.00',
          payment_reference: 'LN-PAY',
        },
      }),
      text: async () => '',
    })),
  });
  await assert.rejects(
    () => provider.fetchRefund({ reference: 'LN-REFUND-UNK' }),
    /unknown status/i,
  );
});
