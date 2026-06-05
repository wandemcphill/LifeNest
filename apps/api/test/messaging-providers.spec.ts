import assert from 'node:assert/strict';
import net from 'node:net';
import test from 'node:test';
import {
  LogEmailProvider,
  ResendEmailProvider,
  SmtpEmailProvider,
} from '../src/modules/email/email.providers';
import {
  LogSmsProvider,
  TermiiSmsProvider,
  TwilioSmsProvider,
} from '../src/modules/sms/sms.providers';
import {
  DisabledPushProvider,
  FcmPushProvider,
} from '../src/modules/push/push.providers';

const originalFetch = globalThis.fetch;

test('email providers report success, retryable failure, and permanent failure', async () => {
  const logResult = await new LogEmailProvider().send({
    messageId: 'email-log-1',
    to: 'patient@example.test',
    subject: 'Welcome',
    text: 'Hello',
  });
  assert.equal(logResult.accepted, true);
  assert.equal(logResult.retryable, false);

  await withEnv(
    {
      RESEND_API_KEY: 'test-resend-key',
      RESEND_FROM: 'LifeNest <no-reply@example.test>',
    },
    async () => {
      mockFetch(202, { id: 'resend-message-1' });
      const success = await new ResendEmailProvider().send({
        messageId: 'email-resend-1',
        to: 'patient@example.test',
        subject: 'Welcome',
        text: 'Hello',
      });
      assert.equal(success.accepted, true);
      assert.equal(success.providerMessageId, 'resend-message-1');

      mockFetch(503, { error: 'temporarily unavailable' });
      const retryable = await new ResendEmailProvider().send({
        messageId: 'email-resend-2',
        to: 'patient@example.test',
        subject: 'Welcome',
        text: 'Hello',
      });
      assert.equal(retryable.accepted, false);
      assert.equal(retryable.retryable, true);
      assert.equal(retryable.failureState, 'provider_unavailable');
    },
  );

  await withEnv({ RESEND_API_KEY: '', RESEND_FROM: '' }, async () => {
    const permanent = await new ResendEmailProvider().send({
      messageId: 'email-resend-3',
      to: 'patient@example.test',
      subject: 'Welcome',
      text: 'Hello',
    });
    assert.equal(permanent.accepted, false);
    assert.equal(permanent.retryable, false);
    assert.equal(permanent.failureState, 'missing_configuration');
  });

  const smtpSuccess = await createSmtpServer('success');
  try {
    await withEnv(
      {
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(smtpSuccess.port),
        SMTP_FROM: 'LifeNest <no-reply@example.test>',
        SMTP_REQUIRE_TLS: 'false',
      },
      async () => {
        const result = await new SmtpEmailProvider().send({
          messageId: 'email-smtp-1',
          to: 'patient@example.test',
          subject: 'Welcome',
          text: 'Hello',
        });
        assert.equal(result.accepted, true);
        assert.equal(result.retryable, false);
      },
    );
  } finally {
    await smtpSuccess.close();
  }

  const smtpRetry = await createSmtpServer('retry');
  try {
    await withEnv(
      {
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(smtpRetry.port),
        SMTP_FROM: 'LifeNest <no-reply@example.test>',
        SMTP_REQUIRE_TLS: 'false',
      },
      async () => {
        const result = await new SmtpEmailProvider().send({
          messageId: 'email-smtp-2',
          to: 'patient@example.test',
          subject: 'Welcome',
          text: 'Hello',
        });
        assert.equal(result.accepted, false);
        assert.equal(result.retryable, true);
        assert.equal(result.failureState, 'provider_unavailable');
      },
    );
  } finally {
    await smtpRetry.close();
  }
});

test('sms providers report success, retryable failure, and permanent failure', async () => {
  const logResult = await new LogSmsProvider().send({
    messageId: 'sms-log-1',
    to: '+15550000000',
    body: 'Verification code',
  });
  assert.equal(logResult.accepted, true);
  assert.equal(logResult.retryable, false);

  await withEnv(
    {
      TERMII_API_KEY: 'test-termii-key',
      TERMII_SENDER_ID: 'LifeNest',
    },
    async () => {
      mockFetch(200, { message_id: 'termii-message-1' });
      const success = await new TermiiSmsProvider().send({
        messageId: 'sms-termii-1',
        to: '+15550000000',
        body: 'Verification code',
      });
      assert.equal(success.accepted, true);
      assert.equal(success.providerMessageId, 'termii-message-1');

      mockFetch(429, { error: 'rate limited' });
      const retryable = await new TermiiSmsProvider().send({
        messageId: 'sms-termii-2',
        to: '+15550000000',
        body: 'Verification code',
      });
      assert.equal(retryable.accepted, false);
      assert.equal(retryable.retryable, true);
      assert.equal(retryable.failureState, 'provider_rate_limited');
    },
  );

  await withEnv({ TERMII_API_KEY: '', TERMII_SENDER_ID: '' }, async () => {
    const permanent = await new TermiiSmsProvider().send({
      messageId: 'sms-termii-3',
      to: '+15550000000',
      body: 'Verification code',
    });
    assert.equal(permanent.accepted, false);
    assert.equal(permanent.retryable, false);
    assert.equal(permanent.failureState, 'missing_configuration');
  });

  await withEnv(
    {
      TWILIO_ACCOUNT_SID: 'AC123',
      TWILIO_AUTH_TOKEN: 'test-token',
      TWILIO_FROM: '+15551111111',
    },
    async () => {
      mockFetch(201, { sid: 'twilio-message-1' });
      const success = await new TwilioSmsProvider().send({
        messageId: 'sms-twilio-1',
        to: '+15550000000',
        body: 'Verification code',
      });
      assert.equal(success.accepted, true);
      assert.equal(success.providerMessageId, 'twilio-message-1');

      mockFetch(500, { error: 'unavailable' });
      const retryable = await new TwilioSmsProvider().send({
        messageId: 'sms-twilio-2',
        to: '+15550000000',
        body: 'Verification code',
      });
      assert.equal(retryable.accepted, false);
      assert.equal(retryable.retryable, true);
      assert.equal(retryable.failureState, 'provider_unavailable');
    },
  );

  await withEnv({ TWILIO_ACCOUNT_SID: '', TWILIO_AUTH_TOKEN: '', TWILIO_FROM: '' }, async () => {
    const permanent = await new TwilioSmsProvider().send({
      messageId: 'sms-twilio-3',
      to: '+15550000000',
      body: 'Verification code',
    });
    assert.equal(permanent.accepted, false);
    assert.equal(permanent.retryable, false);
    assert.equal(permanent.failureState, 'missing_configuration');
  });
});

test('push providers report disabled, success, retryable failure, and permanent failure', async () => {
  const disabled = await new DisabledPushProvider().send();
  assert.equal(disabled.accepted, false);
  assert.equal(disabled.retryable, false);
  assert.equal(disabled.failureState, 'provider_disabled');

  await withEnv({ FCM_SERVER_KEY: 'test-fcm-key' }, async () => {
    mockFetch(200, { message_id: 'fcm-message-1' });
    const success = await new FcmPushProvider().send({
      messageId: 'push-fcm-1',
      token: 'device-token',
      title: 'LifeNest update',
      body: 'You have an update.',
    });
    assert.equal(success.accepted, true);
    assert.equal(success.providerMessageId, 'fcm-message-1');

    mockFetch(503, { error: 'unavailable' });
    const retryable = await new FcmPushProvider().send({
      messageId: 'push-fcm-2',
      token: 'device-token',
      title: 'LifeNest update',
      body: 'You have an update.',
    });
    assert.equal(retryable.accepted, false);
    assert.equal(retryable.retryable, true);
    assert.equal(retryable.failureState, 'provider_unavailable');
  });

  await withEnv({ FCM_SERVER_KEY: '', FCM_ACCESS_TOKEN: '' }, async () => {
    const permanent = await new FcmPushProvider().send({
      messageId: 'push-fcm-3',
      token: 'device-token',
      title: 'LifeNest update',
      body: 'You have an update.',
    });
    assert.equal(permanent.accepted, false);
    assert.equal(permanent.retryable, false);
    assert.equal(permanent.failureState, 'missing_configuration');
  });
});

test.after(() => {
  globalThis.fetch = originalFetch;
});

function mockFetch(status: number, body: Record<string, unknown>) {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;
}

async function withEnv(
  values: Record<string, string>,
  callback: () => Promise<void>,
): Promise<void> {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(values)) {
    previous.set(key, process.env[key]);
    process.env[key] = value;
  }

  try {
    await callback();
  } finally {
    for (const [key, value] of previous.entries()) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    globalThis.fetch = originalFetch;
  }
}

async function createSmtpServer(mode: 'success' | 'retry') {
  const server = net.createServer((socket) => {
    socket.setEncoding('utf8');
    socket.write('220 smtp.test ESMTP\r\n');
    let dataMode = false;
    let buffered = '';

    socket.on('data', (chunk) => {
      buffered += chunk;

      if (dataMode && buffered.includes('\r\n.\r\n')) {
        dataMode = false;
        buffered = '';
        socket.write('250 queued <smtp-message-1>\r\n');
        return;
      }

      const lines = buffered.split(/\r\n/);
      buffered = lines.pop() || '';

      for (const line of lines) {
        if (!line) {
          continue;
        }
        if (/^EHLO/i.test(line)) {
          socket.write('250 smtp.test\r\n');
        } else if (/^MAIL FROM/i.test(line)) {
          socket.write(mode === 'retry' ? '451 temporary failure\r\n' : '250 ok\r\n');
        } else if (/^RCPT TO/i.test(line)) {
          socket.write('250 ok\r\n');
        } else if (/^DATA/i.test(line)) {
          dataMode = true;
          socket.write('354 end with dot\r\n');
        } else if (/^QUIT/i.test(line)) {
          socket.write('221 bye\r\n');
          socket.end();
        } else {
          socket.write('250 ok\r\n');
        }
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.equal(typeof address, 'object');

  return {
    port: (address as net.AddressInfo).port,
    close: () => new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    }),
  };
}
