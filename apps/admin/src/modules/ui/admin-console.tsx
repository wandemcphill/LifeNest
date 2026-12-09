import Link from 'next/link';
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react';

export const adminFont =
  "'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export function AdminPage({
  eyebrow: _eyebrow,
  title,
  description,
  actions,
  subnav,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  subnav?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="ln-page">
      <header className="ln-page-header">
        <div>
          <h1 className="ln-page-title">{title}</h1>
          {description ? <p className="ln-page-desc">{description}</p> : null}
        </div>
        {actions ? <div className="ln-page-actions">{actions}</div> : null}
      </header>
      {subnav}
      {children}
    </main>
  );
}

export function AdminAlert({
  tone,
  message,
}: {
  tone: 'error' | 'success' | 'info';
  message: string;
}) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className="ln-alert" data-tone={tone}>
      <span>{message}</span>
    </div>
  );
}

export function AdminState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="ln-state-box">
      <div className="ln-state-title">{title}</div>
      <p className="ln-state-detail">{detail}</p>
    </div>
  );
}

export function AdminPanel({
  title,
  meta,
  actions,
  children,
}: {
  title?: string;
  meta?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ln-panel">
      {title || actions ? (
        <div className="ln-panel-header">
          <div>
            {title ? <h2 className="ln-panel-title">{title}</h2> : null}
            {meta ? <p className="ln-panel-meta">{meta}</p> : null}
          </div>
          {actions ? <div className="ln-page-actions">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export type AdminButtonVariant =
  | 'default'
  | 'selected'
  | 'primary'
  | 'danger'
  | 'danger-solid'
  | 'ghost';

export function AdminButton({
  children,
  disabled,
  onClick,
  type = 'button',
  tone = 'default',
  variant,
  size = 'md',
  style,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit';
  tone?: 'default' | 'selected';
  variant?: AdminButtonVariant;
  size?: 'sm' | 'md';
  style?: CSSProperties;
}) {
  const resolvedVariant = variant ?? tone;

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      style={style}
      className="ln-btn"
      data-variant={resolvedVariant === 'default' ? undefined : resolvedVariant}
      data-size={size === 'sm' ? 'sm' : undefined}
    >
      {children}
    </button>
  );
}

export function AdminField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="ln-field">
      <span>{label}</span>
      {children}
      {hint ? <span style={{ color: 'var(--ln-muted)', fontSize: 11, fontWeight: 500 }}>{hint}</span> : null}
    </label>
  );
}

export const adminInputStyle: CSSProperties = {
  width: '100%',
  minHeight: 38,
  boxSizing: 'border-box',
  padding: '8px 11px',
  border: '1px solid var(--ln-border-strong)',
  borderRadius: 6,
  background: 'var(--ln-surface)',
  color: 'var(--ln-ink)',
  fontSize: 13,
  fontWeight: 500,
};

export function AdminToolbar({ children }: { children: ReactNode }) {
  return <div className="ln-toolbar">{children}</div>;
}

export function AdminFacts({
  items,
}: {
  items: ReadonlyArray<{ label: string; value: ReactNode; mono?: boolean }>;
}) {
  return (
    <dl className="ln-facts">
      {items.map((item) => (
        <div key={item.label} style={{ minWidth: 0 }}>
          <dt>{item.label}</dt>
          <dd className={item.mono ? 'ln-mono' : undefined}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export type StatusTone = 'ok' | 'warn' | 'hold' | 'danger' | 'neutral';

export function statusToneFor(status?: string | null): StatusTone {
  const normalized = (status || '').trim().toLowerCase();
  if (
    [
      'approved',
      'active',
      'verified',
      'paid',
      'released',
      'resolved',
      'settled',
      'completed',
      'ready',
      'ok',
      'healthy',
      'passed',
      'clear',
      'low',
      'valid',
    ].includes(normalized)
  ) {
    return 'ok';
  }
  if (
    [
      'in_review',
      'pending',
      'pending_review',
      'submitted',
      'processing',
      'requested',
      'queued',
      'open',
      'under_review',
      'medium',
      'watch',
      'resubmitted',
      'funded',
    ].includes(normalized)
  ) {
    return 'warn';
  }
  if (['hold', 'held', 'elevated', 'escalated', 'expiring', 'locked', 'no_checkout'].includes(normalized)) {
    return 'hold';
  }
  if (
    [
      'rejected',
      'suspended',
      'revoked',
      'disputed',
      'failed',
      'critical',
      'high',
      'blocked',
      'invalid',
      'suspicious',
      'mismatch',
    ].includes(normalized)
  ) {
    return 'danger';
  }
  return 'neutral';
}

export function humanizeStatus(value?: string | null) {
  if (!value || !value.trim()) {
    return 'Not provided';
  }
  return value
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function StatusBadge({
  status,
  label,
  tone,
}: {
  status?: string | null;
  label?: string;
  tone?: StatusTone;
}) {
  const resolvedTone = tone ?? statusToneFor(status);
  const text = label ?? humanizeStatus(status);
  return (
    <span className="ln-badge" data-tone={resolvedTone}>
      <span className="ln-badge-dot" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}

export interface AdminTabItem<T extends string = string> {
  readonly id: T;
  readonly label: string;
  readonly count?: number;
}

export function AdminTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: ReadonlyArray<AdminTabItem<NoInfer<T>>>;
  active: T;
  onChange: (next: NoInfer<T>) => void;
}) {
  return (
    <div className="ln-tabs" role="tablist">
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-active={isActive ? 'true' : 'false'}
            className="ln-tab"
            onClick={() => onChange(tab.id)}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' ? <span className="ln-tab-count">{tab.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function ClinicalReviewNav({
  active,
}: {
  active: 'professionals' | 'hospitals' | 'laboratories' | 'pharmacies' | 'storefronts';
}) {
  const items = [
    { id: 'professionals', label: 'Professionals', href: '/professionals' },
    { id: 'hospitals', label: 'Hospitals', href: '/hospitals' },
    { id: 'laboratories', label: 'Laboratories', href: '/laboratories' },
    { id: 'pharmacies', label: 'Pharmacies', href: '/pharmacies' },
    { id: 'storefronts', label: 'Storefronts', href: '/storefronts' },
  ] as const;

  return (
    <nav className="ln-tabs" aria-label="Clinical and commerce review consoles">
      {items.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          className="ln-tab"
          data-active={item.id === active ? 'true' : 'false'}
          aria-current={item.id === active ? 'page' : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function AdminConfirmDialog({
  open,
  title,
  detail,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  detail: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="ln-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ln-confirm-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <div className="ln-modal">
        <h2 id="ln-confirm-title" className="ln-modal-title">
          {title}
        </h2>
        <p className="ln-modal-body">{detail}</p>
        <div className="ln-modal-actions">
          <AdminButton disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </AdminButton>
          <AdminButton
            variant={destructive ? 'danger-solid' : 'primary'}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? 'Working...' : confirmLabel}
          </AdminButton>
        </div>
      </div>
    </div>
  );
}

export function CopyableId({ value }: { value?: string | null }) {
  const [copied, setCopied] = useState(false);
  if (!value) {
    return <span style={{ color: 'var(--ln-muted)' }}>Not provided</span>;
  }

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(value || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
      <span className="ln-mono" style={{ overflowWrap: 'anywhere' }}>
        {value}
      </span>
      <button
        type="button"
        className="ln-btn"
        data-variant="ghost"
        data-size="sm"
        onClick={() => void onCopy()}
        title="Copy identifier"
        style={{ padding: '2px 6px', minHeight: 24, fontSize: 11 }}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </span>
  );
}

export function messageFromUnknown(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function textOrMissing(value: unknown) {
  if (typeof value === 'string' && value.trim()) {
    return value;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  return 'Not provided';
}

export function formatWhen(value?: string | null) {
  if (!value) {
    return 'Not provided';
  }

  const time = Date.parse(value);

  if (!Number.isFinite(time)) {
    return value;
  }

  return new Date(time).toLocaleString();
}

export function formatAmount(amount: unknown, currency?: string) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return 'Not provided';
  }

  const rendered = amount.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return currency ? `${currency} ${rendered}` : rendered;
}

export function returnedLabel(count: number, noun: string) {
  return `${count} ${noun} returned`;
}
