import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

export const adminFont =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export function AdminPage({
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>{eyebrow}</p>
          <h1 style={titleStyle}>{title}</h1>
          {description ? <p style={descriptionStyle}>{description}</p> : null}
        </div>
        <div style={actionRowStyle}>
          <Link href="/" style={linkButtonStyle}>
            Dashboard
          </Link>
          {actions}
        </div>
      </header>
      {children}
    </main>
  );
}

export function AdminAlert({
  tone,
  message,
}: {
  tone: 'error' | 'success';
  message: string;
}) {
  const isError = tone === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      style={{
        marginBottom: 14,
        padding: '12px 14px',
        border: `1px solid ${isError ? '#EDB8B8' : '#BFDCC8'}`,
        borderRadius: 8,
        background: isError ? '#FCE8E8' : '#EAF6EE',
        color: isError ? '#991B1B' : '#166534',
        fontSize: 14,
        fontWeight: 700,
        lineHeight: 1.45,
      }}
    >
      {message}
    </div>
  );
}

export function AdminState({ title, detail }: { title: string; detail: string }) {
  return (
    <div style={panelStyle}>
      <div style={{ fontSize: 15, fontWeight: 800 }}>{title}</div>
      <p style={{ margin: '6px 0 0', color: '#647067', fontSize: 14, lineHeight: 1.45 }}>{detail}</p>
    </div>
  );
}

export function AdminPanel({
  title,
  meta,
  children,
}: {
  title?: string;
  meta?: string;
  children: ReactNode;
}) {
  return (
    <section style={panelStyle}>
      {title ? (
        <div style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0, color: '#17211B', fontSize: 18, lineHeight: 1.3 }}>{title}</h2>
          {meta ? <p style={{ margin: '6px 0 0', color: '#647067', fontSize: 13 }}>{meta}</p> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function AdminButton({
  children,
  disabled,
  onClick,
  type = 'button',
  tone = 'default',
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit';
  tone?: 'default' | 'selected';
}) {
  const selected = tone === 'selected';

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      style={{
        minHeight: 34,
        padding: '7px 10px',
        border: selected ? '1px solid #5E7E5D' : '1px solid #B9C8B8',
        borderRadius: 6,
        background: disabled ? '#EEF1EC' : selected ? '#E8F1E6' : '#FFFFFF',
        color: disabled ? '#778176' : selected ? '#1F4D24' : '#223027',
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontSize: 13,
        fontWeight: 800,
      }}
    >
      {children}
    </button>
  );
}

export function AdminField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label style={{ display: 'grid', gap: 6, color: '#344139', fontSize: 13, fontWeight: 800 }}>
      {label}
      {children}
    </label>
  );
}

export const adminInputStyle: CSSProperties = {
  width: '100%',
  minHeight: 38,
  boxSizing: 'border-box',
  padding: '8px 10px',
  border: '1px solid #C9D3C7',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#1F2923',
  fontSize: 14,
  fontWeight: 600,
};

export function AdminToolbar({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 16 }}>
      {children}
    </div>
  );
}

export function AdminFacts({
  items,
}: {
  items: ReadonlyArray<{ label: string; value: string }>;
}) {
  return (
    <dl
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
        gap: 10,
        margin: 0,
      }}
    >
      {items.map((item) => (
        <div key={item.label} style={{ minWidth: 0 }}>
          <dt style={{ color: '#637065', fontSize: 12, fontWeight: 800 }}>{item.label}</dt>
          <dd style={{ margin: '4px 0 0', color: '#17211B', fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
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

const pageStyle: CSSProperties = {
  minHeight: '100vh',
  padding: 32,
  background: '#F6F7F4',
  color: '#1F2923',
  fontFamily: adminFont,
};

const headerStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-end',
  gap: 20,
  flexWrap: 'wrap',
  marginBottom: 24,
};

const eyebrowStyle: CSSProperties = {
  margin: '0 0 8px',
  color: '#647067',
  fontSize: 13,
  fontWeight: 700,
  letterSpacing: 0,
  textTransform: 'uppercase',
};

const titleStyle: CSSProperties = {
  margin: 0,
  color: '#17211B',
  fontSize: 32,
  lineHeight: 1.15,
};

const descriptionStyle: CSSProperties = {
  maxWidth: 680,
  margin: '8px 0 0',
  color: '#5D665F',
  fontSize: 14,
  lineHeight: 1.45,
};

const actionRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  alignItems: 'center',
};

const linkButtonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 34,
  padding: '7px 10px',
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
  fontWeight: 800,
  textDecoration: 'none',
};

const panelStyle: CSSProperties = {
  marginBottom: 14,
  padding: 18,
  border: '1px solid #DDE3DA',
  borderRadius: 8,
  background: '#FFFFFF',
  boxShadow: '0 1px 2px rgba(22, 33, 27, 0.05)',
};
