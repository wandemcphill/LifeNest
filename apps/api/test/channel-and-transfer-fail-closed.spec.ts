import assert from 'node:assert/strict';
import test from 'node:test';
import { deliverChannel } from '../src/modules/notifications/channel-delivery';
import { assertTransferConfigured } from '../src/modules/payments/provider-transfer';

test('email, sms, and push are not reported sent without a configured provider', async () => {
  const previous = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    SENDGRID_API_KEY: process.env.SENDGRID_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
    TWILIO_FROM: process.env.TWILIO_FROM,
    FCM_SERVER_KEY: process.env.FCM_SERVER_KEY,
  };
  delete process.env.RESEND_API_KEY;
  delete process.env.SENDGRID_API_KEY;
  delete process.env.EMAIL_FROM;
  delete process.env.TWILIO_ACCOUNT_SID;
  delete process.env.TWILIO_AUTH_TOKEN;
  delete process.env.TWILIO_FROM;
  delete process.env.FCM_SERVER_KEY;
  try {
    const email = await deliverChannel('email', { to: 'member@example.com', subject: 'Code', text: 'code' });
    const sms = await deliverChannel('sms', { to: '+2348000000000', text: 'code' });
    const push = await deliverChannel('push', { deviceToken: 'device-token', title: 'LifeNest', body: 'hello' });
    assert.equal(email.sent, false);
    assert.equal(sms.sent, false);
    assert.equal(push.sent, false);
    assert.match(email.reason, /not sent/i);
    assert.match(sms.reason, /not sent/i);
    assert.match(push.reason, /not sent/i);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('live provider transfers fail closed without secret keys', () => {
  const paystack = process.env.PAYSTACK_SECRET_KEY;
  const korapay = process.env.KORAPAY_SECRET_KEY;
  const kora = process.env.KORA_SECRET_KEY;
  delete process.env.PAYSTACK_SECRET_KEY;
  delete process.env.KORAPAY_SECRET_KEY;
  delete process.env.KORA_SECRET_KEY;
  try {
    assert.throws(() => assertTransferConfigured('paystack'), /not configured/);
    assert.throws(() => assertTransferConfigured('korapay'), /not configured/);
  } finally {
    if (paystack === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = paystack;
    if (korapay === undefined) delete process.env.KORAPAY_SECRET_KEY;
    else process.env.KORAPAY_SECRET_KEY = korapay;
    if (kora === undefined) delete process.env.KORA_SECRET_KEY;
    else process.env.KORA_SECRET_KEY = kora;
  }
});
