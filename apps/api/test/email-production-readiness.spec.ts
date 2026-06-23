import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

// EmailService + the provider factory only depend on @nestjs/common (Logger)
// plus PrismaService / QueueRegistryService as constructor-metadata types. Stub
// those so the real EmailService and createEmailProvider can be imported and
// exercised against fakes.
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStubProxy = createNestCommonStub();

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  if (request.includes('redis/queue-registry.service')) {
    return { QueueRegistryService: class QueueRegistryService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { createEmailProvider, NoopEmailProvider } = require(
  '../src/modules/email/email-provider.factory',
) as typeof import('../src/modules/email/email-provider.factory');
const { EmailService } = require('../src/modules/email/email.service') as typeof import(
  '../src/modules/email/email.service'
);

// ---- provider selection / fallback -----------------------------------------

test('provider selection: Resend chosen when RESEND_API_KEY is present', () => {
  assert.equal(createEmailProvider({ RESEND_API_KEY: 'rk' } as any).name, 'resend');
});

test('provider selection: AWS SES chosen when full SES credentials are present', () => {
  const provider = createEmailProvider({
    AWS_SES_ACCESS_KEY_ID: 'id',
    AWS_SES_SECRET_ACCESS_KEY: 'secret',
    AWS_SES_REGION: 'us-east-1',
  } as any);
  assert.equal(provider.name, 'ses');
});

test('provider selection: Postmark chosen when only POSTMARK_SERVER_TOKEN is present', () => {
  assert.equal(createEmailProvider({ POSTMARK_SERVER_TOKEN: 'pm' } as any).name, 'postmark');
});

test('provider selection: precedence is Resend → SES → Postmark', () => {
  const all = createEmailProvider({
    RESEND_API_KEY: 'rk',
    AWS_SES_ACCESS_KEY_ID: 'id',
    AWS_SES_SECRET_ACCESS_KEY: 'secret',
    AWS_SES_REGION: 'us-east-1',
    POSTMARK_SERVER_TOKEN: 'pm',
  } as any);
  assert.equal(all.name, 'resend');

  const sesOverPostmark = createEmailProvider({
    AWS_SES_ACCESS_KEY_ID: 'id',
    AWS_SES_SECRET_ACCESS_KEY: 'secret',
    AWS_SES_REGION: 'us-east-1',
    POSTMARK_SERVER_TOKEN: 'pm',
  } as any);
  assert.equal(sesOverPostmark.name, 'ses');
});

test('provider fallback: no credentials → Noop provider that does NOT fabricate delivery', async () => {
  const provider = createEmailProvider({} as any);
  assert.equal(provider.name, 'noop');
  assert.ok(provider instanceof NoopEmailProvider);

  const result = await provider.send({
    to: 'user@example.test',
    subject: 'Verify your email',
    html: '<p>hi</p>',
    text: 'hi',
  });
  assert.equal(result.accepted, false, 'noop must report the email was not sent');
  assert.equal(result.providerMessageId, null);
});

// ---- transactional email dispatch (creation + queue wiring) ----------------

function fakeDeps() {
  const created: any[] = [];
  const updated: any[] = [];
  const enqueued: any[] = [];
  const prisma = {
    emailDelivery: {
      create: async ({ data }: any) => {
        created.push(data);
        return { id: `email-${created.length}`, attempts: 0, ...data };
      },
      update: async ({ where, data }: any) => {
        updated.push({ where, data });
        return {};
      },
    },
  };
  const queue = {
    enqueue: async (name: string, _x: unknown, payload: any, opts: any) => {
      enqueued.push({ name, payload, opts });
    },
  };
  return { created, updated, enqueued, prisma, queue };
}

const recipient = { id: 'user-1', email: 'ada@example.test', name: 'Ada' };

test('verification email: persists an email_verification row and enqueues an email job', async () => {
  const d = fakeDeps();
  const service = new EmailService(d.prisma as any, d.queue as any);

  const result = await service.sendVerificationEmail(recipient, 'verify-token-123');

  assert.equal(d.created.length, 1);
  assert.equal(d.created[0].template, 'email_verification');
  assert.equal(d.created[0].to, 'ada@example.test');
  assert.equal(d.created[0].userId, 'user-1');
  assert.equal(d.created[0].status, 'queued');
  assert.ok(d.created[0].html.includes('verify-token-123'), 'token is embedded in the email body');

  assert.equal(d.enqueued.length, 1);
  assert.equal(d.enqueued[0].name, 'email');
  assert.equal(d.enqueued[0].payload.template, 'email_verification');
  assert.equal(d.enqueued[0].payload.emailId, result.emailId);
  assert.equal(result.queued, true);
});

test('password reset email: persists a password_reset row and enqueues an email job', async () => {
  const d = fakeDeps();
  const service = new EmailService(d.prisma as any, d.queue as any);

  await service.sendPasswordResetEmail(recipient, 'reset-token-xyz');

  assert.equal(d.created[0].template, 'password_reset');
  assert.ok(d.created[0].html.includes('reset-token-xyz'));
  assert.equal(d.enqueued[0].payload.template, 'password_reset');
});

test('welcome email: persists a welcome row and enqueues an email job', async () => {
  const d = fakeDeps();
  const service = new EmailService(d.prisma as any, d.queue as any);

  await service.sendWelcomeEmail(recipient);

  assert.equal(d.created[0].template, 'welcome');
  assert.equal(d.enqueued[0].name, 'email');
  assert.equal(d.enqueued[0].payload.template, 'welcome');
});

test('queue failure falls back to inline delivery (verification is never silently dropped)', async () => {
  const previousEnv = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    POSTMARK_SERVER_TOKEN: process.env.POSTMARK_SERVER_TOKEN,
    AWS_SES_ACCESS_KEY_ID: process.env.AWS_SES_ACCESS_KEY_ID,
  };
  // Force the Noop provider so inline delivery makes no network calls.
  delete process.env.RESEND_API_KEY;
  delete process.env.POSTMARK_SERVER_TOKEN;
  delete process.env.AWS_SES_ACCESS_KEY_ID;

  try {
    const d = fakeDeps();
    d.queue.enqueue = async () => {
      throw new Error('redis unavailable');
    };
    const service = new EmailService(d.prisma as any, d.queue as any);

    const result = await service.sendVerificationEmail(recipient, 'verify-token-789');

    // Row was still created, the job was attempted, and inline delivery ran and
    // recorded a terminal state (Noop → failed) rather than dropping the email.
    assert.equal(d.created.length, 1);
    assert.equal(result.queued, false);
    assert.ok(
      d.updated.some((u) => u.data.status === 'failed'),
      'inline delivery recorded a terminal delivery state',
    );
  } finally {
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});
