/**
 * Transactional email templates. Pure functions — no provider/IO — so they are
 * trivially unit-testable. Each returns subject + html + text.
 */

export type EmailTemplateName =
  | 'email_verification'
  | 'password_reset'
  | 'welcome'
  | 'generic';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const BRAND = 'LifeNest';

function appBaseUrl(): string {
  return (
    process.env.APP_PUBLIC_URL ??
    process.env.WEB_APP_URL ??
    'https://app.lifenest.example'
  ).replace(/\/$/, '');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f6f7f4;font-family:Inter,Segoe UI,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 24px">
    <h1 style="color:#17211b;font-size:22px;margin:0 0 16px">${escapeHtml(BRAND)}</h1>
    <div style="background:#fff;border:1px solid #dde3da;border-radius:10px;padding:24px;color:#1f2923;font-size:15px;line-height:1.5">
      <h2 style="margin:0 0 12px;font-size:18px;color:#17211b">${escapeHtml(title)}</h2>
      ${bodyHtml}
    </div>
    <p style="color:#8a948c;font-size:12px;margin:16px 0 0">You received this email because an action was taken on your ${escapeHtml(BRAND)} account.</p>
  </div></body></html>`;
}

function button(href: string, label: string): string {
  return `<p style="margin:20px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:#166534;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:700">${escapeHtml(label)}</a></p>
  <p style="font-size:13px;color:#5d665f">If the button does not work, copy this link into your browser:<br><span style="word-break:break-all">${escapeHtml(href)}</span></p>`;
}

export function renderVerificationEmail(params: {
  token: string;
  name?: string;
}): RenderedEmail {
  const verifyUrl = `${appBaseUrl()}/verify-email?token=${encodeURIComponent(params.token)}`;
  const greeting = params.name ? `Hi ${escapeHtml(params.name)},` : 'Hi,';
  return {
    subject: `Verify your ${BRAND} email`,
    html: layout(
      'Confirm your email address',
      `<p>${greeting}</p><p>Confirm your email address to finish setting up your ${escapeHtml(BRAND)} account. This link expires in 24 hours.</p>${button(verifyUrl, 'Verify email')}`,
    ),
    text: `${greeting}\n\nConfirm your email address to finish setting up your ${BRAND} account. This link expires in 24 hours.\n\n${verifyUrl}`,
  };
}

export function renderPasswordResetEmail(params: {
  token: string;
  name?: string;
}): RenderedEmail {
  const resetUrl = `${appBaseUrl()}/reset-password?token=${encodeURIComponent(params.token)}`;
  const greeting = params.name ? `Hi ${escapeHtml(params.name)},` : 'Hi,';
  return {
    subject: `Reset your ${BRAND} password`,
    html: layout(
      'Reset your password',
      `<p>${greeting}</p><p>We received a request to reset your password. This link expires in 1 hour. If you did not request this, you can safely ignore this email.</p>${button(resetUrl, 'Reset password')}`,
    ),
    text: `${greeting}\n\nWe received a request to reset your password. This link expires in 1 hour. If you did not request this, ignore this email.\n\n${resetUrl}`,
  };
}

export function renderWelcomeEmail(params: { name?: string }): RenderedEmail {
  const greeting = params.name ? `Welcome, ${escapeHtml(params.name)}!` : `Welcome to ${BRAND}!`;
  return {
    subject: `Welcome to ${BRAND}`,
    html: layout(
      greeting,
      `<p>Your account is ready. Explore consultations, rooms, and the creator economy from your dashboard.</p>${button(appBaseUrl(), `Open ${BRAND}`)}`,
    ),
    text: `${greeting}\n\nYour account is ready. Open ${BRAND}: ${appBaseUrl()}`,
  };
}

export function renderGenericEmail(params: {
  subject: string;
  heading?: string;
  bodyText: string;
  ctaUrl?: string;
  ctaLabel?: string;
}): RenderedEmail {
  const paragraphs = params.bodyText
    .split('\n')
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('');
  const cta = params.ctaUrl ? button(params.ctaUrl, params.ctaLabel ?? 'Open') : '';
  return {
    subject: params.subject,
    html: layout(params.heading ?? params.subject, `${paragraphs}${cta}`),
    text: `${params.bodyText}${params.ctaUrl ? `\n\n${params.ctaUrl}` : ''}`,
  };
}
