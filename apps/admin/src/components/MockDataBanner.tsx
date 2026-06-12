import type { CSSProperties } from 'react';

/**
 * MockDataBanner — a high-contrast, unmistakable notice that the surface below
 * renders demonstration data, NOT production metrics.
 *
 * Truthfulness requirement: any admin page that displays fabricated/static
 * operational figures MUST render this banner ABOVE its metrics and charts so
 * an operator can never confuse it with real production data.
 */
export function MockDataBanner({
  label = 'DEMO DATA',
  detail = 'These figures are static placeholders and are NOT production metrics.',
}: {
  label?: string;
  detail?: string;
}) {
  return (
    <div role="status" aria-live="polite" style={bannerStyle}>
      <span style={badgeStyle}>{label}</span>
      <span style={detailStyle}>
        <strong style={headlineStyle}>Not production metrics.</strong> {detail}
      </span>
    </div>
  );
}

export default MockDataBanner;

const bannerStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 12,
  marginBottom: 18,
  padding: '12px 16px',
  border: '2px solid #B45309',
  borderLeft: '8px solid #B45309',
  borderRadius: 8,
  background: '#FEF3C7',
  color: '#7C2D12',
};

const badgeStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '4px 10px',
  borderRadius: 6,
  background: '#B45309',
  color: '#FFFFFF',
  fontSize: 12,
  fontWeight: 800,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  whiteSpace: 'nowrap',
};

const headlineStyle: CSSProperties = {
  fontWeight: 800,
};

const detailStyle: CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  lineHeight: 1.4,
};
