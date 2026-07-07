import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import {
  dispensePrescription,
  listPharmacyPrescriptions,
  type PharmacyPrescriptionDto,
} from '../../console/console-api';
import { CapabilityGate, ConsoleLayout } from '../../console/console-shell';

type LoadState = 'loading' | 'ready' | 'error';

// A prescription is actionable here once a clinician has sent it to this
// pharmacy; everything before that (draft, review, approval) happens on the
// clinical side. `issued` is included because dispense also accepts a
// prescription that skipped an explicit "send to pharmacy" step.
const DISPENSABLE_STATUSES = new Set(['sent_to_pharmacy', 'issued']);

const STATUS_LABELS: Record<string, string> = {
  sent_to_pharmacy: 'Awaiting dispense',
  issued: 'Awaiting dispense',
  dispensed: 'Dispensed',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
};

// This is a pharmacy staff queue: this Console page never shows the clinical
// authoring lifecycle (draft/review/approval) — only what's addressed to this
// pharmacy, which the backend already scopes to sent_to_pharmacy onward.
const ConsolePrescriptionsPage: ConsolePage = () => {
  const { organization, authorizedRequest } = useConsoleAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading prescriptions…');
  const [prescriptions, setPrescriptions] = useState<PharmacyPrescriptionDto[]>([]);
  const [rowBusy, setRowBusy] = useState<string>();
  const [rowMsg, setRowMsg] = useState<Record<string, string>>({});

  const orgId = organization?.id;

  const load = useCallback(async () => {
    if (!orgId) {
      return;
    }
    setState('loading');
    try {
      const list = await authorizedRequest((token) => listPharmacyPrescriptions(token, orgId));
      setPrescriptions(list);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load prescriptions.');
    }
  }, [authorizedRequest, orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const dispense = useCallback(
    async (prescription: PharmacyPrescriptionDto) => {
      setRowBusy(prescription.id);
      setRowMsg((prev) => ({ ...prev, [prescription.id]: '' }));
      try {
        await authorizedRequest((token) => dispensePrescription(token, prescription.id));
        await load();
      } catch (error) {
        setRowMsg((prev) => ({
          ...prev,
          [prescription.id]: error instanceof Error ? error.message : 'Could not dispense.',
        }));
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load],
  );

  const queued = prescriptions.filter((p) => DISPENSABLE_STATUSES.has(p.status));
  const history = prescriptions.filter((p) => !DISPENSABLE_STATUSES.has(p.status));

  return (
    <ConsoleLayout
      title="Prescriptions"
      eyebrow="Pharmacy"
      description="Prescriptions sent to this pharmacy. Dispense marks a prescription fulfilled — this is a regulated action, so verify the patient and items before confirming."
    >
      <CapabilityGate capability="prescriptions">
        {state === 'loading' && <p style={mutedStyle}>{message}</p>}
        {state === 'error' && (
          <p style={errorStyle} role="alert">
            {message}{' '}
            <button type="button" onClick={() => void load()} style={inlineButtonStyle}>
              Retry
            </button>
          </p>
        )}

        {state === 'ready' && (
          <>
            <section style={cardStyle}>
              <h2 style={cardTitleStyle}>Awaiting dispense</h2>
              {queued.length === 0 ? (
                <p style={mutedStyle}>Nothing queued. New prescriptions will appear here.</p>
              ) : (
                <table style={tableStyle}>
                  <thead>
                    <tr>
                      <th style={thStyle}>Patient</th>
                      <th style={thStyle}>Medicine(s)</th>
                      <th style={thStyle}>Dosage</th>
                      <th style={thStyle}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {queued.map((prescription) => (
                      <tr key={prescription.id}>
                        <td style={tdStyle}>{prescription.patientId.slice(0, 8)}</td>
                        <td style={tdStyle}>
                          {prescription.items.map((item) => item.medicineName).join(', ') || '—'}
                        </td>
                        <td style={tdStyle}>
                          {prescription.items
                            .map((item) => item.dosage)
                            .filter(Boolean)
                            .join(', ') ||
                            prescription.dosage ||
                            '—'}
                        </td>
                        <td style={tdStyle}>
                          <button
                            type="button"
                            disabled={rowBusy === prescription.id}
                            onClick={() => void dispense(prescription)}
                            style={primaryButtonStyle}
                          >
                            {rowBusy === prescription.id ? 'Dispensing…' : 'Dispense'}
                          </button>
                          {rowMsg[prescription.id] && (
                            <p style={{ ...mutedStyle, marginTop: 6 }}>{rowMsg[prescription.id]}</p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section style={cardStyle}>
              <h2 style={cardTitleStyle}>History</h2>
              {history.length === 0 ? (
                <p style={mutedStyle}>No completed or cancelled prescriptions yet.</p>
              ) : (
                <table style={tableStyle}>
                  <thead>
                    <tr>
                      <th style={thStyle}>Patient</th>
                      <th style={thStyle}>Medicine(s)</th>
                      <th style={thStyle}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((prescription) => (
                      <tr key={prescription.id}>
                        <td style={tdStyle}>{prescription.patientId.slice(0, 8)}</td>
                        <td style={tdStyle}>
                          {prescription.items.map((item) => item.medicineName).join(', ') || '—'}
                        </td>
                        <td style={tdStyle}>
                          <span style={statusTagStyle(prescription.status)}>
                            {STATUS_LABELS[prescription.status] ?? prescription.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}
      </CapabilityGate>
    </ConsoleLayout>
  );
};

export default ConsolePrescriptionsPage;

function statusTagStyle(status: string): CSSProperties {
  const palette: Record<string, { bg: string; fg: string }> = {
    dispensed: { bg: '#E7F0E9', fg: '#1F6E43' },
    cancelled: { bg: '#EEE', fg: '#6B746C' },
    rejected: { bg: '#FBE4E1', fg: '#8A2318' },
  };
  const { bg, fg } = palette[status] ?? { bg: '#EEE', fg: '#6B746C' };
  return {
    padding: '2px 8px',
    borderRadius: 999,
    background: bg,
    color: fg,
    fontSize: 11,
    fontWeight: 800,
    textTransform: 'capitalize',
  };
}

const cardStyle: CSSProperties = {
  padding: 18,
  border: '1px solid #DDE3DA',
  borderRadius: 10,
  background: '#FFFFFF',
  marginBottom: 18,
};
const cardTitleStyle: CSSProperties = { margin: '0 0 12px', fontSize: 17, fontWeight: 800 };
const mutedStyle: CSSProperties = { margin: 0, fontSize: 13, color: '#6B746C' };
const errorStyle: CSSProperties = { margin: 0, fontSize: 13, color: '#8A2318', fontWeight: 600 };
const inlineButtonStyle: CSSProperties = {
  border: 'none',
  background: 'none',
  color: '#1F6E43',
  fontWeight: 800,
  cursor: 'pointer',
  textDecoration: 'underline',
};
const tableStyle: CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 14 };
const thStyle: CSSProperties = {
  textAlign: 'left',
  padding: '8px 10px',
  borderBottom: '2px solid #E3E8E1',
  fontSize: 12,
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: 0.4,
  color: '#6B746C',
};
const tdStyle: CSSProperties = { padding: '9px 10px', borderBottom: '1px solid #EDF1EC' };
const primaryButtonStyle: CSSProperties = {
  minHeight: 32,
  padding: '5px 14px',
  border: '1px solid #1F6E43',
  borderRadius: 6,
  background: '#1F6E43',
  color: '#FFFFFF',
  fontSize: 13,
  fontWeight: 800,
  cursor: 'pointer',
};
