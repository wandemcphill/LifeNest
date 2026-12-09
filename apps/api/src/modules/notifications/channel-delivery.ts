export type DeliveryChannel = 'email' | 'sms' | 'push';

export interface ChannelDeliveryResult {
  readonly sent: boolean;
  readonly channel: DeliveryChannel;
  readonly provider?: string;
  readonly reason: string;
}

type ProviderFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

function env(name: string): string {
  return `${process.env[name] || ''}`.trim();
}

function fetchImpl(): ProviderFetch | undefined {
  const candidate = (globalThis as { fetch?: ProviderFetch }).fetch;
  return typeof candidate === 'function' ? candidate : undefined;
}

export async function deliverChannel(
  channel: DeliveryChannel,
  input: {
    readonly to?: string;
    readonly subject?: string;
    readonly text?: string;
    readonly deviceToken?: string;
    readonly title?: string;
    readonly body?: string;
  },
): Promise<ChannelDeliveryResult> {
  if (channel === 'email') {
    return deliverEmail(input.to || '', input.subject || 'LifeNest', input.text || '');
  }
  if (channel === 'sms') {
    return deliverSms(input.to || '', input.text || input.body || '');
  }
  return deliverPush(input.deviceToken || input.to || '', input.title || 'LifeNest', input.body || input.text || '');
}

async function deliverEmail(to: string, subject: string, text: string): Promise<ChannelDeliveryResult> {
  const recipient = to.trim();
  if (!recipient) {
    return { sent: false, channel: 'email', reason: 'Email delivery has no recipient, so the message was not sent.' };
  }
  const resendKey = env('RESEND_API_KEY');
  const sendgridKey = env('SENDGRID_API_KEY');
  const from = env('EMAIL_FROM');
  if (!from || (!resendKey && !sendgridKey)) {
    return {
      sent: false,
      channel: 'email',
      reason: 'Email delivery is not configured, so the message was not sent.',
    };
  }
  const fetch = fetchImpl();
  if (!fetch) {
    return { sent: false, channel: 'email', reason: 'Email delivery has no HTTP client, so the message was not sent.' };
  }
  if (resendKey) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [recipient], subject, text }),
    });
    return response.ok
      ? { sent: true, channel: 'email', provider: 'resend', reason: 'Email was accepted by Resend.' }
      : { sent: false, channel: 'email', provider: 'resend', reason: `Resend rejected the email (${response.status}).` };
  }
  const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${sendgridKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: recipient }] }],
      from: { email: from },
      subject,
      content: [{ type: 'text/plain', value: text }],
    }),
  });
  return response.ok
    ? { sent: true, channel: 'email', provider: 'sendgrid', reason: 'Email was accepted by SendGrid.' }
    : { sent: false, channel: 'email', provider: 'sendgrid', reason: `SendGrid rejected the email (${response.status}).` };
}

async function deliverSms(to: string, body: string): Promise<ChannelDeliveryResult> {
  const recipient = to.trim();
  const sid = env('TWILIO_ACCOUNT_SID');
  const token = env('TWILIO_AUTH_TOKEN');
  const from = env('TWILIO_FROM');
  if (!recipient) {
    return { sent: false, channel: 'sms', reason: 'SMS delivery has no recipient, so the message was not sent.' };
  }
  if (!sid || !token || !from) {
    return { sent: false, channel: 'sms', reason: 'SMS delivery is not configured, so the message was not sent.' };
  }
  const fetch = fetchImpl();
  if (!fetch) {
    return { sent: false, channel: 'sms', reason: 'SMS delivery has no HTTP client, so the message was not sent.' };
  }
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: recipient, From: from, Body: body }).toString(),
  });
  return response.ok
    ? { sent: true, channel: 'sms', provider: 'twilio', reason: 'SMS was accepted by Twilio.' }
    : { sent: false, channel: 'sms', provider: 'twilio', reason: `Twilio rejected the SMS (${response.status}).` };
}

async function deliverPush(deviceToken: string, title: string, body: string): Promise<ChannelDeliveryResult> {
  const token = deviceToken.trim();
  const serverKey = env('FCM_SERVER_KEY');
  if (!token) {
    return { sent: false, channel: 'push', reason: 'Push delivery has no device token, so the notification was not sent.' };
  }
  if (!serverKey) {
    return { sent: false, channel: 'push', reason: 'No push provider is configured, so the notification was not sent.' };
  }
  const fetch = fetchImpl();
  if (!fetch) {
    return { sent: false, channel: 'push', reason: 'Push delivery has no HTTP client, so the notification was not sent.' };
  }
  const response = await fetch('https://fcm.googleapis.com/fcm/send', {
    method: 'POST',
    headers: { Authorization: `key=${serverKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: token, notification: { title, body } }),
  });
  return response.ok
    ? { sent: true, channel: 'push', provider: 'fcm', reason: 'Push was accepted by FCM.' }
    : { sent: false, channel: 'push', provider: 'fcm', reason: `FCM rejected the push (${response.status}).` };
}
