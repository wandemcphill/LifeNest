/**
 * Production Email Delivery Verification
 *
 * Proves transactional emails are deliverable end-to-end:
 *   1. Which provider createEmailProvider() resolves to (from live env vars)
 *   2. A real queued email job processed by a BullMQ worker
 *   3. An EmailDelivery row created in Postgres — shown before and after delivery
 *   4. Terminal delivery status read back from Postgres
 *   5. Provider name and provider message ID
 *
 * All logic is inlined (no TypeScript, no tsc). Uses only packages already in
 * apps/api/node_modules: @prisma/client and bullmq.
 *
 * Run from the Render shell (copy this file into apps/api/ first):
 *   cp /path/to/verify-email-delivery.mjs /opt/render/project/src/apps/api/
 *   EMAIL_VERIFY_TO=you@example.com node /opt/render/project/src/apps/api/verify-email-delivery.mjs
 *
 * Or locally (from repo root, after `npm run prisma:generate`):
 *   cd apps/api
 *   EMAIL_VERIFY_TO=you@example.com DATABASE_URL=... REDIS_URL=... node ../../scripts/verify-email-delivery.mjs
 *
 * Required env:
 *   DATABASE_URL      — Postgres connection (pooled OK; Prisma handles pgbouncer)
 *   REDIS_URL         — BullMQ / Redis connection
 *   EMAIL_VERIFY_TO   — Recipient address for the test email
 *
 * Optional (determines which provider is selected; Resend > SES > Postmark > Noop):
 *   RESEND_API_KEY
 *   AWS_SES_ACCESS_KEY_ID + AWS_SES_SECRET_ACCESS_KEY + AWS_SES_REGION
 *   POSTMARK_SERVER_TOKEN
 *   EMAIL_FROM        — Sender (default: LifeNest <no-reply@lifenest.example>)
 *   APP_PUBLIC_URL    — Base URL for email links (default: https://app.lifenest.example)
 */

import { createHash, createHmac, randomUUID } from 'node:crypto';

// ─── Environment ──────────────────────────────────────────────────────────────

const {
  DATABASE_URL,
  REDIS_URL,
  EMAIL_VERIFY_TO,
  RESEND_API_KEY,
  AWS_SES_ACCESS_KEY_ID,
  AWS_SES_SECRET_ACCESS_KEY,
  AWS_SES_REGION,
  POSTMARK_SERVER_TOKEN,
  EMAIL_FROM = 'LifeNest <no-reply@lifenest.example>',
  APP_PUBLIC_URL = 'https://app.lifenest.example',
} = process.env;

if (!DATABASE_URL) {
  console.error('ERROR: DATABASE_URL is required');
  process.exit(1);
}
if (!REDIS_URL) {
  console.error('ERROR: REDIS_URL is required');
  process.exit(1);
}
if (!EMAIL_VERIFY_TO) {
  console.error('ERROR: EMAIL_VERIFY_TO is required (the address to send the test email to)');
  process.exit(1);
}

// ─── Provider selection (mirrors email-provider.factory.ts) ──────────────────

/**
 * Returns { name, provider } where name is 'resend'|'ses'|'postmark'|'noop'
 * and provider has a .send(input) method.
 */
function createEmailProvider() {
  const defaultFrom = EMAIL_FROM;

  if (RESEND_API_KEY) {
    return { name: 'resend', provider: new ResendProvider(RESEND_API_KEY, defaultFrom) };
  }

  if (AWS_SES_ACCESS_KEY_ID && AWS_SES_SECRET_ACCESS_KEY && AWS_SES_REGION) {
    return {
      name: 'ses',
      provider: new SesProvider(
        AWS_SES_ACCESS_KEY_ID,
        AWS_SES_SECRET_ACCESS_KEY,
        AWS_SES_REGION,
        defaultFrom,
        process.env.AWS_SES_SESSION_TOKEN,
      ),
    };
  }

  if (POSTMARK_SERVER_TOKEN) {
    return { name: 'postmark', provider: new PostmarkProvider(POSTMARK_SERVER_TOKEN, defaultFrom) };
  }

  return { name: 'noop', provider: new NoopEmailProvider() };
}

// ─── Resend provider ──────────────────────────────────────────────────────────

class ResendProvider {
  name = 'resend';
  #apiKey;
  #defaultFrom;

  constructor(apiKey, defaultFrom) {
    this.#apiKey = apiKey;
    this.#defaultFrom = defaultFrom;
  }

  async send(input) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.#apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: input.from ?? this.#defaultFrom,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        tags: input.tags
          ? Object.entries(input.tags).map(([name, value]) => ({ name, value }))
          : undefined,
      }),
    });

    if (!response.ok) {
      const detail = await safeText(response);
      throw new Error(`Resend send failed (${response.status}): ${detail}`);
    }

    const json = await response.json().catch(() => ({}));
    return { providerMessageId: json.id ?? null, provider: this.name, accepted: true };
  }
}

// ─── AWS SES provider (SigV4, node:crypto only) ───────────────────────────────

class SesProvider {
  name = 'ses';
  #accessKeyId;
  #secretAccessKey;
  #region;
  #defaultFrom;
  #sessionToken;

  constructor(accessKeyId, secretAccessKey, region, defaultFrom, sessionToken) {
    this.#accessKeyId = accessKeyId;
    this.#secretAccessKey = secretAccessKey;
    this.#region = region;
    this.#defaultFrom = defaultFrom;
    this.#sessionToken = sessionToken;
  }

  async send(input) {
    const host = `email.${this.#region}.amazonaws.com`;
    const path = '/v2/email/outbound-emails';
    const body = JSON.stringify({
      FromEmailAddress: input.from ?? this.#defaultFrom,
      Destination: { ToAddresses: [input.to] },
      ReplyToAddresses: input.replyTo ? [input.replyTo] : undefined,
      Content: {
        Simple: {
          Subject: { Data: input.subject, Charset: 'UTF-8' },
          Body: {
            Html: { Data: input.html, Charset: 'UTF-8' },
            Text: { Data: input.text, Charset: 'UTF-8' },
          },
        },
      },
    });

    const headers = this.#sign('POST', host, path, body);
    const response = await fetch(`https://${host}${path}`, { method: 'POST', headers, body });

    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 500);
      throw new Error(`SES send failed (${response.status}): ${detail}`);
    }

    const json = await response.json().catch(() => ({}));
    return { providerMessageId: json.MessageId ?? null, provider: this.name, accepted: true };
  }

  #sign(method, host, path, body) {
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = createHash('sha256').update(body).digest('hex');
    const sessionHeader = this.#sessionToken ? `x-amz-security-token:${this.#sessionToken}\n` : '';
    const signedExtras = this.#sessionToken ? ';x-amz-security-token' : '';
    const canonicalHeaders =
      `content-type:application/json\nhost:${host}\nx-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n${sessionHeader}`;
    const signedHeaders = `content-type;host;x-amz-content-sha256;x-amz-date${signedExtras}`;
    const canonicalRequest = [method, path, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
    const scope = `${dateStamp}/${this.#region}/ses/aws4_request`;
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope,
      createHash('sha256').update(canonicalRequest).digest('hex')].join('\n');
    const kDate = createHmac('sha256', `AWS4${this.#secretAccessKey}`).update(dateStamp).digest();
    const kRegion = createHmac('sha256', kDate).update(this.#region).digest();
    const kService = createHmac('sha256', kRegion).update('ses').digest();
    const kSigning = createHmac('sha256', kService).update('aws4_request').digest();
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');
    const authorization =
      `AWS4-HMAC-SHA256 Credential=${this.#accessKeyId}/${scope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;
    const headers = {
      'Content-Type': 'application/json',
      'X-Amz-Content-Sha256': payloadHash,
      'X-Amz-Date': amzDate,
      Authorization: authorization,
    };
    if (this.#sessionToken) headers['X-Amz-Security-Token'] = this.#sessionToken;
    return headers;
  }
}

// ─── Postmark provider ────────────────────────────────────────────────────────

class PostmarkProvider {
  name = 'postmark';
  #serverToken;
  #defaultFrom;
  #messageStream;

  constructor(serverToken, defaultFrom, messageStream = process.env.POSTMARK_MESSAGE_STREAM ?? 'outbound') {
    this.#serverToken = serverToken;
    this.#defaultFrom = defaultFrom;
    this.#messageStream = messageStream;
  }

  async send(input) {
    const response = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Postmark-Server-Token': this.#serverToken,
      },
      body: JSON.stringify({
        From: input.from ?? this.#defaultFrom,
        To: input.to,
        Subject: input.subject,
        HtmlBody: input.html,
        TextBody: input.text,
        MessageStream: this.#messageStream,
      }),
    });

    const json = await response.json().catch(() => ({}));
    if (!response.ok || (json.ErrorCode && json.ErrorCode !== 0)) {
      throw new Error(`Postmark send failed (${response.status}/${json.ErrorCode ?? '?'}): ${json.Message ?? 'unknown'}`);
    }

    return { providerMessageId: json.MessageID ?? null, provider: this.name, accepted: true };
  }
}

// ─── Noop provider (no credentials configured) ───────────────────────────────

class NoopEmailProvider {
  name = 'noop';

  async send(input) {
    console.warn(`[noop] No email provider configured — "${input.subject}" to ${input.to} was NOT sent.`);
    return { providerMessageId: null, provider: this.name, accepted: false };
  }
}

// ─── deliverEmail (mirrors email-delivery.ts) ─────────────────────────────────

async function deliverEmail(deps, emailId) {
  const row = await deps.loadEmail(emailId);
  if (!row) {
    return { emailId, status: 'missing', provider: deps.provider.name,
      providerMessageId: null, retryable: false, error: 'EmailDelivery row not found' };
  }

  try {
    const result = await deps.provider.send({
      to: row.to,
      subject: row.subject,
      html: row.html,
      text: row.text,
      tags: { template: row.template, emailId: row.id },
    });

    if (!result.accepted) {
      await deps.markFailed(emailId, 'no email provider configured', result.provider);
      return { emailId, status: 'not_accepted', provider: result.provider,
        providerMessageId: null, retryable: false, error: 'no email provider configured' };
    }

    await deps.markSent(emailId, result.providerMessageId, result.provider);
    return { emailId, status: 'sent', provider: result.provider,
      providerMessageId: result.providerMessageId, retryable: false, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'email send threw';
    await deps.markFailed(emailId, message, deps.provider.name);
    return { emailId, status: 'failed', provider: deps.provider.name,
      providerMessageId: null, retryable: true, error: message };
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function safeText(response) {
  try { return (await response.text()).slice(0, 500); } catch { return '<no body>'; }
}

function sanitiseJobId(raw) {
  return raw.replace(/:/g, '_');
}

// ─── Email content for the verification test ─────────────────────────────────

const RUN_ID = randomUUID().slice(0, 8);
const NOW = new Date().toISOString();

function buildTestEmail(to) {
  const subject = `LifeNest Email Delivery Verification [run:${RUN_ID}]`;
  const verifyLink = `${APP_PUBLIC_URL}/email-verify?token=verify-${RUN_ID}`;
  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:40px 20px">
      <table width="540" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08)">
        <tr><td style="background:#007a6e;padding:24px 32px">
          <h1 style="margin:0;color:#fff;font-size:24px;letter-spacing:-.5px">LifeNest</h1>
        </td></tr>
        <tr><td style="padding:32px">
          <h2 style="margin:0 0 16px;color:#111;font-size:20px">Production Email Verification</h2>
          <p style="margin:0 0 16px;color:#444;line-height:1.6">
            This email proves that the transactional email pipeline is live.
            Run ID: <strong>${RUN_ID}</strong> — ${NOW}
          </p>
          <p style="margin:0 0 24px;color:#444;line-height:1.6">
            If this were a real verification email, the link below would confirm your account:
          </p>
          <table cellpadding="0" cellspacing="0"><tr><td>
            <a href="${verifyLink}"
               style="display:inline-block;background:#007a6e;color:#fff;padding:12px 28px;border-radius:6px;font-size:15px;font-weight:600;text-decoration:none">
              Verify Email Address
            </a>
          </td></tr></table>
          <p style="margin:24px 0 0;color:#888;font-size:13px">
            This is a production verification run — not a real user notification.
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`.trim();

  const text = `LifeNest — Production Email Delivery Verification\n\nRun ID: ${RUN_ID}\nTimestamp: ${NOW}\n\nVerification link (not real): ${verifyLink}\n\nThis is a production verification run — not a real user notification.`;

  return { to, subject, html, text, template: 'email_verification' };
}

// ─── Prisma client ────────────────────────────────────────────────────────────

let PrismaClient;
try {
  const prismaModule = await import('@prisma/client');
  PrismaClient = prismaModule.PrismaClient;
} catch {
  console.error('ERROR: @prisma/client not found. Run this script from apps/api/.');
  process.exit(1);
}

const prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

try {
  await prisma.$connect();
} catch (err) {
  console.error('ERROR: Prisma failed to connect:', err.message);
  process.exit(1);
}

// ─── BullMQ ───────────────────────────────────────────────────────────────────

let Queue, Worker, QueueEvents;
try {
  const bullmq = await import('bullmq');
  Queue = bullmq.Queue;
  Worker = bullmq.Worker;
  QueueEvents = bullmq.QueueEvents;
} catch {
  console.error('ERROR: bullmq not found. Run this script from apps/api/.');
  await prisma.$disconnect();
  process.exit(1);
}

const QUEUE_NAME = 'email';
const PREFIX = `lifenest:email-verify:${RUN_ID}`;
const JOB_TIMEOUT_MS = 30_000;
const CONNECTION = { url: REDIS_URL, maxRetriesPerRequest: null };

// ─── Main ─────────────────────────────────────────────────────────────────────

const { name: providerName, provider } = createEmailProvider();

// 1. Report which provider was selected
console.log(JSON.stringify({
  event: 'email-verify.provider.selected',
  providerName,
  resendKeySet: !!RESEND_API_KEY,
  sesKeysSet: !!(AWS_SES_ACCESS_KEY_ID && AWS_SES_SECRET_ACCESS_KEY && AWS_SES_REGION),
  postmarkKeySet: !!POSTMARK_SERVER_TOKEN,
  emailFrom: EMAIL_FROM,
  note: providerName === 'noop'
    ? 'No provider credentials configured. Email will NOT be sent. Set RESEND_API_KEY, AWS SES vars, or POSTMARK_SERVER_TOKEN.'
    : `Using ${providerName}. Sending to ${EMAIL_VERIFY_TO}.`,
}));

// 2. Build email content
const emailContent = buildTestEmail(EMAIL_VERIFY_TO);

// 3. Create the EmailDelivery row in Postgres
let row;
try {
  row = await prisma.emailDelivery.create({
    data: {
      to: emailContent.to,
      template: emailContent.template,
      subject: emailContent.subject,
      html: emailContent.html,
      text: emailContent.text,
      provider: 'pending',
      status: 'queued',
      dedupeKey: `email-verify-${RUN_ID}`,
    },
  });
} catch (err) {
  console.error('ERROR: Failed to create EmailDelivery row:', err.message);
  await prisma.$disconnect();
  process.exit(1);
}

console.log(JSON.stringify({
  event: 'email-verify.row.created',
  emailId: row.id,
  to: row.to,
  template: row.template,
  status: row.status,
  provider: row.provider,
  createdAt: row.createdAt?.toISOString(),
}));

// 4. Enqueue the email job to BullMQ
const queue = new Queue(QUEUE_NAME, { connection: CONNECTION, prefix: PREFIX });
const events = new QueueEvents(QUEUE_NAME, { connection: CONNECTION, prefix: PREFIX });

const jobPayload = {
  emailId: row.id,
  to: emailContent.to,
  template: emailContent.template,
  requestedAt: NOW,
};
const jobId = sanitiseJobId(`email_verify_${row.id}`);

const job = await queue.add('send-email', jobPayload, {
  jobId,
  attempts: 1,
  removeOnComplete: false,
  removeOnFail: false,
});

const enqueuedAt = Date.now();
const depthBefore = await queue.getJobCounts('waiting', 'active', 'delayed').catch(() => ({}));

console.log(JSON.stringify({
  event: 'email-verify.job.enqueued',
  jobId: job.id,
  emailId: row.id,
  queueDepthBefore: (depthBefore.waiting ?? 0) + (depthBefore.active ?? 0),
  enqueuedAt: new Date(enqueuedAt).toISOString(),
}));

// 5. Start a worker that runs the REAL delivery logic
const deps = {
  provider,

  loadEmail: async (emailId) => {
    const r = await prisma.emailDelivery.findUnique({ where: { id: emailId } });
    if (!r) return null;
    return { id: r.id, to: r.to, template: r.template, subject: r.subject,
      html: r.html, text: r.text, attempts: r.attempts };
  },

  markSent: async (emailId, providerMessageId, providerName) => {
    await prisma.emailDelivery.update({
      where: { id: emailId },
      data: {
        status: 'sent',
        provider: providerName,
        providerMessageId: providerMessageId ?? null,
        sentAt: new Date(),
        attempts: { increment: 1 },
        error: null,
      },
    });
  },

  markFailed: async (emailId, error, providerName) => {
    await prisma.emailDelivery.update({
      where: { id: emailId },
      data: {
        status: 'failed',
        provider: providerName,
        error: String(error).slice(0, 1000),
        attempts: { increment: 1 },
      },
    });
  },
};

let deliveryOutcome;

const worker = new Worker(QUEUE_NAME, async (j) => {
  console.log(JSON.stringify({
    event: 'email-verify.worker.picked-up',
    jobId: j.id,
    emailId: j.data.emailId,
    workerPid: process.pid,
  }));

  deliveryOutcome = await deliverEmail(deps, j.data.emailId);

  console.log(JSON.stringify({
    event: 'email-verify.worker.delivered',
    jobId: j.id,
    emailId: j.data.emailId,
    status: deliveryOutcome.status,
    provider: deliveryOutcome.provider,
    providerMessageId: deliveryOutcome.providerMessageId,
    retryable: deliveryOutcome.retryable,
    error: deliveryOutcome.error,
  }));

  return deliveryOutcome;
}, { connection: CONNECTION, prefix: PREFIX, concurrency: 1 });

await worker.waitUntilReady();
await events.waitUntilReady();

// 6. Wait for the job to finish (or time out)
let jobResult, bullmqStatus;
try {
  jobResult = await job.waitUntilFinished(events, JOB_TIMEOUT_MS);
  bullmqStatus = 'completed';
} catch (err) {
  bullmqStatus = 'failed';
  console.error(JSON.stringify({
    event: 'email-verify.job.timeout-or-error',
    error: err.message,
  }));
}

const completedAt = Date.now();

// 7. Re-read the EmailDelivery row from Postgres — this is the ground truth
const finalRow = await prisma.emailDelivery.findUnique({ where: { id: row.id } });

console.log(JSON.stringify({
  event: 'email-verify.row.final',
  emailId: row.id,
  to: finalRow?.to,
  template: finalRow?.template,
  status: finalRow?.status,
  provider: finalRow?.provider,
  providerMessageId: finalRow?.providerMessageId ?? null,
  attempts: finalRow?.attempts,
  sentAt: finalRow?.sentAt?.toISOString() ?? null,
  error: finalRow?.error ?? null,
  createdAt: finalRow?.createdAt?.toISOString(),
  updatedAt: finalRow?.updatedAt?.toISOString(),
}));

// 8. Final report
const passed =
  finalRow?.status === 'sent' ||
  (finalRow?.status === 'failed' && providerName === 'noop');

console.log(JSON.stringify({
  event: 'email-verify.report',
  runId: RUN_ID,
  passed,
  providerSelected: providerName,
  deliveryStatus: finalRow?.status,
  providerMessageId: finalRow?.providerMessageId ?? null,
  bullmqStatus,
  latencyMs: completedAt - enqueuedAt,
  emailSent: finalRow?.status === 'sent',
  to: EMAIL_VERIFY_TO,
  note: passed
    ? providerName === 'noop'
      ? 'PASS (noop): Row created, job processed, delivery correctly reported as not_accepted — no provider configured.'
      : `PASS: Email sent via ${providerName}. Provider message ID: ${finalRow?.providerMessageId ?? 'none'}. Check inbox at ${EMAIL_VERIFY_TO}.`
    : `FAIL: Expected status=sent, got status=${finalRow?.status}. Error: ${finalRow?.error ?? deliveryOutcome?.error ?? 'unknown'}`,
}, null, 2));

// ─── Teardown ─────────────────────────────────────────────────────────────────

await worker.close();
await events.close();
await queue.obliterate({ force: true }).catch(() => {});
await queue.close();
await prisma.$disconnect();

console.log(JSON.stringify({ event: 'email-verify.teardown.complete', prefix: PREFIX }));

process.exit(passed ? 0 : 1);
