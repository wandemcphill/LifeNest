import { AdminFacts, formatAmount, formatWhen, textOrMissing } from '../ui/admin-console';

export function ReconciliationDetail({ report }: { report: object }) {
  const value = report as Record<string, unknown>;
  const id = textOrMissing(value.id);
  const generatedAt = typeof value.generatedAt === 'string' ? value.generatedAt : undefined;
  const createdAt = typeof value.createdAt === 'string' ? value.createdAt : undefined;
  const summary = isRecord(value.summary) ? value.summary : undefined;
  const totals = isRecord(value.totals) ? value.totals : isRecord(summary?.totals) ? summary.totals : undefined;
  const filters = isRecord(value.filters) ? value.filters : undefined;
  const mismatches = Array.isArray(value.mismatches) ? value.mismatches : undefined;
  const records = Array.isArray(value.records) ? value.records : undefined;
  const missingProviderRecords = Array.isArray(value.missingProviderRecords)
    ? value.missingProviderRecords
    : undefined;
  const unmatchedProviderRecords = Array.isArray(value.unmatchedProviderRecords)
    ? value.unmatchedProviderRecords
    : undefined;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <AdminFacts
        items={[
          { label: 'Report', value: id },
          { label: 'Generated', value: formatWhen(generatedAt || createdAt) },
          {
            label: 'Reported count',
            value:
              typeof value.transactionCount === 'number'
                ? String(value.transactionCount)
                : typeof summary?.escrowCount === 'number'
                  ? String(summary.escrowCount)
                  : 'Not provided',
          },
          {
            label: 'Records',
            value: records ? String(records.length) : 'Not provided',
          },
          {
            label: 'Mismatches',
            value: mismatches ? String(mismatches.length) : 'Not provided',
          },
          {
            label: 'Missing provider records',
            value: missingProviderRecords ? String(missingProviderRecords.length) : 'Not provided',
          },
          {
            label: 'Unmatched provider records',
            value: unmatchedProviderRecords ? String(unmatchedProviderRecords.length) : 'Not provided',
          },
        ]}
      />
      <FactBlock title="Filters" value={filters} />
      <FactBlock title="Totals" value={totals} money />
      <FactBlock title="Status counts" value={isRecord(value.byStatus) ? value.byStatus : isRecord(summary?.byStatus) ? summary.byStatus : undefined} />
      <IdList title="Released without payment" ids={stringList(summary?.releasedWithoutPayment)} />
      <IdList title="Disputed held" ids={stringList(summary?.disputedHeld)} />
      <IdList title="Stale release pending" ids={stringList(summary?.staleReleasePending)} />
      <IdList title="Missing provider references" ids={stringList(value.missingProviderRecords)} />
      {mismatches ? (
        <div>
          <h3 style={subheadingStyle}>Mismatches</h3>
          {mismatches.length === 0 ? <p style={mutedStyle}>No mismatches were returned.</p> : null}
          <div style={{ display: 'grid', gap: 8 }}>
            {mismatches.map((mismatch, index) => (
              <MismatchRow key={mismatchKey(mismatch, index)} mismatch={mismatch} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function FactBlock({
  title,
  value,
  money = false,
}: {
  title: string;
  value: Record<string, unknown> | undefined;
  money?: boolean;
}) {
  const entries = value
    ? Object.entries(value).filter(([, item]) => isScalar(item))
    : [];

  return (
    <div>
      <h3 style={subheadingStyle}>{title}</h3>
      {entries.length === 0 ? <p style={mutedStyle}>Not included in this report.</p> : null}
      {entries.length > 0 ? (
        <AdminFacts
          items={entries.map(([key, item]) => ({
            label: labelForKey(key),
            value: money && typeof item === 'number' ? formatAmount(item) : textOrMissing(item),
          }))}
        />
      ) : null}
    </div>
  );
}

function IdList({ title, ids }: { title: string; ids?: readonly string[] }) {
  if (!ids) {
    return null;
  }

  return (
    <div>
      <h3 style={subheadingStyle}>
        {title} ({ids.length})
      </h3>
      {ids.length === 0 ? <p style={mutedStyle}>None returned.</p> : null}
      {ids.length > 0 ? (
        <ul style={{ margin: 0, paddingLeft: 18, color: '#344139', fontSize: 13, lineHeight: 1.5 }}>
          {ids.map((id) => (
            <li key={id}>{id}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function MismatchRow({ mismatch }: { mismatch: unknown }) {
  if (!isRecord(mismatch)) {
    return <p style={mutedStyle}>{textOrMissing(mismatch)}</p>;
  }

  return (
    <div style={{ padding: 10, border: '1px solid #E1E5DD', borderRadius: 6, background: '#FBFCFA' }}>
      <AdminFacts
        items={[
          { label: 'Reference', value: textOrMissing(mismatch.reference) },
          { label: 'Field', value: textOrMissing(mismatch.field) },
          { label: 'Local', value: textOrMissing(mismatch.local) },
          { label: 'Provider', value: textOrMissing(mismatch.provider) },
        ]}
      />
    </div>
  );
}

function mismatchKey(mismatch: unknown, index: number) {
  if (!isRecord(mismatch)) {
    return `mismatch-${index}`;
  }

  return `${textOrMissing(mismatch.reference)}-${textOrMissing(mismatch.field)}-${index}`;
}

function stringList(value: unknown) {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isScalar(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function labelForKey(key: string) {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const subheadingStyle = {
  margin: '0 0 8px',
  color: '#17211B',
  fontSize: 14,
};

const mutedStyle = {
  margin: 0,
  color: '#647067',
  fontSize: 13,
};
