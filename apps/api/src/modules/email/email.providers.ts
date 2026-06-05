import { Buffer } from 'node:buffer';
import net from 'node:net';
import os from 'node:os';
import tls from 'node:tls';
import { messagingConfigFromEnv } from '../../config/messaging.config';
import { logRuntimeEvent } from '../../common/observability/runtime-logger';
import type {
  EmailFailureState,
  EmailProviderInterface,
  EmailSendInput,
  EmailSendResult,
} from './email.types';

export class LogEmailProvider implements EmailProviderInterface {
  readonly provider = 'log' as const;

  async send(input: EmailSendInput): Promise<EmailSendResult> {
    logRuntimeEvent({
      event: 'messaging.email.log_provider.accepted',
      correlation: input.correlation,
      metadata: {
        channel: 'email',
        provider: this.provider,
        messageId: input.messageId,
        notificationId: input.notificationId,
        status: 'accepted',
      },
    });

    return {
      accepted: true,
      providerMessageId: `email-log:${input.messageId || Date.now()}`,
      retryable: false,
      provider: this.provider,
    };
  }
}

export class ResendEmailProvider implements EmailProviderInterface {
  readonly provider = 'resend' as const;

  async send(input: EmailSendInput): Promise<EmailSendResult> {
    const config = messagingConfigFromEnv().email;
    const apiKey = config.resend.apiKey;
    const from = input.from || config.resend.from || config.from;
    const recipients = normalizeRecipients(input.to);

    if (!apiKey || !from) {
      return failure(this.provider, 'missing_configuration', false);
    }

    if (!recipients.length) {
      return failure(this.provider, 'invalid_recipient', false);
    }

    try {
      const response = await fetchWithTimeout(
        `${trimTrailingSlash(config.resend.baseUrl)}/emails`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            from,
            to: recipients,
            subject: input.subject,
            text: input.text,
            html: input.html,
            reply_to: input.replyTo,
          }),
        },
        config.resend.timeoutMs,
      );
      const body = await parseJson(response);

      if (response.ok) {
        return {
          accepted: true,
          providerMessageId: optionalString(body.id) || optionalString(body.messageId),
          retryable: false,
          provider: this.provider,
          statusCode: response.status,
        };
      }

      return failure(this.provider, failureStateForStatus(response.status), retryableStatus(response.status), response.status);
    } catch (error) {
      return failure(this.provider, error instanceof TimeoutError ? 'provider_timeout' : 'provider_exception', true);
    }
  }
}

export class SmtpEmailProvider implements EmailProviderInterface {
  readonly provider = 'smtp' as const;

  async send(input: EmailSendInput): Promise<EmailSendResult> {
    const config = messagingConfigFromEnv().email;
    const smtp = config.smtp;
    const from = input.from || smtp.from || config.from;
    const recipients = normalizeRecipients(input.to);

    if (!smtp.host || !from) {
      return failure(this.provider, 'missing_configuration', false);
    }

    if (!recipients.length) {
      return failure(this.provider, 'invalid_recipient', false);
    }

    let client: SmtpClient | undefined;

    try {
      client = await SmtpClient.connect({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        timeoutMs: smtp.timeoutMs,
      });
      await client.expect([220]);
      await client.command(`EHLO ${os.hostname() || 'lifenest.local'}`, [250]);

      if (!smtp.secure && smtp.requireTls) {
        await client.command('STARTTLS', [220]);
        client = await client.upgradeToTls(smtp.host, smtp.timeoutMs);
        await client.command(`EHLO ${os.hostname() || 'lifenest.local'}`, [250]);
      }

      if (smtp.username && smtp.password) {
        await client.command('AUTH LOGIN', [334]);
        await client.command(Buffer.from(smtp.username).toString('base64'), [334]);
        await client.command(Buffer.from(smtp.password).toString('base64'), [235]);
      }

      await client.command(`MAIL FROM:<${from}>`, [250]);
      for (const recipient of recipients) {
        await client.command(`RCPT TO:<${recipient}>`, [250, 251]);
      }
      await client.command('DATA', [354]);
      await client.writeData(formatEmailMessage(input, from, recipients));
      const dataResponse = await client.expect([250]);
      await client.command('QUIT', [221]).catch(() => undefined);

      return {
        accepted: true,
        providerMessageId: smtpMessageId(dataResponse, input.messageId),
        retryable: false,
        provider: this.provider,
      };
    } catch (error) {
      return failure(
        this.provider,
        smtpFailureState(error),
        smtpFailureState(error) !== 'authentication_failed' && smtpFailureState(error) !== 'provider_rejected',
      );
    } finally {
      client?.close();
    }
  }
}

export function createEmailProvider(): EmailProviderInterface {
  const provider = messagingConfigFromEnv().email.provider;

  switch (provider) {
    case 'resend':
      return new ResendEmailProvider();
    case 'smtp':
      return new SmtpEmailProvider();
    case 'log':
    default:
      return new LogEmailProvider();
  }
}

function normalizeRecipients(value: string | string[]): string[] {
  const recipients = Array.isArray(value) ? value : [value];
  return recipients.map((recipient) => `${recipient || ''}`.trim()).filter(Boolean);
}

function formatEmailMessage(input: EmailSendInput, from: string, recipients: string[]): string {
  const messageId = input.messageId || `email-${Date.now()}`;
  const lines = [
    `From: ${from}`,
    `To: ${recipients.join(', ')}`,
    `Subject: ${sanitizeHeader(input.subject)}`,
    `Message-ID: <${sanitizeHeader(messageId)}@lifenest.local>`,
    'MIME-Version: 1.0',
    input.html ? 'Content-Type: text/html; charset=utf-8' : 'Content-Type: text/plain; charset=utf-8',
    '',
    input.html || input.text || '',
  ];

  return `${lines.join('\r\n').replace(/\r\n\./g, '\r\n..')}\r\n.\r\n`;
}

function sanitizeHeader(value: string): string {
  return `${value || ''}`.replace(/[\r\n]+/g, ' ').trim();
}

function failure(
  provider: EmailSendResult['provider'],
  failureState: EmailFailureState,
  retryable: boolean,
  statusCode?: number,
): EmailSendResult {
  return {
    accepted: false,
    retryable,
    failureState,
    provider,
    statusCode,
  };
}

function failureStateForStatus(status: number): EmailFailureState {
  if (status === 401 || status === 403) {
    return 'authentication_failed';
  }
  if (status === 408) {
    return 'provider_timeout';
  }
  if (status === 429) {
    return 'provider_rate_limited';
  }
  if (status >= 500) {
    return 'provider_unavailable';
  }
  return 'provider_rejected';
}

function retryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function smtpFailureState(error: unknown): EmailFailureState {
  const message = error instanceof Error ? error.message : String(error);
  if (/auth|535|534|530/i.test(message)) {
    return 'authentication_failed';
  }
  if (/timeout/i.test(message)) {
    return 'provider_timeout';
  }
  if (/421|450|451|452/i.test(message)) {
    return 'provider_unavailable';
  }
  if (/550|551|552|553|554/i.test(message)) {
    return 'provider_rejected';
  }
  return 'provider_exception';
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      throw new TimeoutError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function parseJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const parsed = await response.json();
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}

function optionalString(value: unknown): string | undefined {
  const normalized = `${value || ''}`.trim();
  return normalized || undefined;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function smtpMessageId(response: string, fallback?: string): string {
  const bracketed = response.match(/<([^>]+)>/)?.[1];
  return bracketed || fallback || `smtp:${Date.now()}`;
}

class TimeoutError extends Error {
  constructor() {
    super('provider_timeout');
    this.name = 'TimeoutError';
  }
}

class SmtpClient {
  private buffer = '';
  private socket: net.Socket | tls.TLSSocket;

  private constructor(socket: net.Socket | tls.TLSSocket) {
    this.socket = socket;
    this.socket.setEncoding('utf8');
    this.socket.on('data', (chunk) => {
      this.buffer += chunk;
    });
  }

  static async connect(input: {
    host: string;
    port: number;
    secure: boolean;
    timeoutMs: number;
  }): Promise<SmtpClient> {
    const socket = input.secure
      ? tls.connect({ host: input.host, port: input.port, servername: input.host })
      : net.connect({ host: input.host, port: input.port });
    socket.setTimeout(input.timeoutMs);

    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('secureConnect', resolve);
      socket.once('error', reject);
      socket.once('timeout', () => reject(new TimeoutError()));
    });

    return new SmtpClient(socket);
  }

  async upgradeToTls(host: string, timeoutMs: number): Promise<SmtpClient> {
    const tlsSocket = tls.connect({
      socket: this.socket,
      servername: host,
    });
    tlsSocket.setTimeout(timeoutMs);

    await new Promise<void>((resolve, reject) => {
      tlsSocket.once('secureConnect', resolve);
      tlsSocket.once('error', reject);
      tlsSocket.once('timeout', () => reject(new TimeoutError()));
    });

    return new SmtpClient(tlsSocket);
  }

  async command(command: string, expectedCodes: number[]): Promise<string> {
    this.socket.write(`${command}\r\n`);
    return this.expect(expectedCodes);
  }

  async writeData(data: string): Promise<void> {
    this.socket.write(data);
  }

  async expect(expectedCodes: number[]): Promise<string> {
    const response = await this.readResponse();
    const code = Number(response.slice(0, 3));

    if (!expectedCodes.includes(code)) {
      throw new Error(`SMTP ${code || 'unknown'}`);
    }

    return response;
  }

  close(): void {
    this.socket.destroy();
  }

  private async readResponse(): Promise<string> {
    const startedAt = Date.now();

    while (Date.now() - startedAt < 30_000) {
      const lines = this.buffer.split(/\r\n/);
      const completeIndex = lines.findIndex((line) => /^\d{3} /.test(line));

      if (completeIndex >= 0) {
        const responseLines = lines.slice(0, completeIndex + 1);
        this.buffer = lines.slice(completeIndex + 1).join('\r\n');
        return responseLines.join('\n');
      }

      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    throw new TimeoutError();
  }
}
