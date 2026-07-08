import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import {
  listClinicPrescriptions,
  sendPrescriptionToPharmacy,
  type PharmacyPrescriptionDto,
} from '../../console/console-api';
import { CapabilityGate, ConsoleLayout } from '../../console/console-shell';

type LoadState = 'loading' | 'ready' | 'error';

// A prescription is routable to a pharmacy once a clinician has approved/issued
// it and it has not already been sent onward. `sent_to_pharmacy` and
// `dispensed` have left this clinic's hands; everything earlier is still being
// authored and cannot be routed yet.
const ROUTABLE_STATUSES = new Set(['approved', 'issued']);

const STATUS_LABELS: Record<string, string> = {
  pending_review: 'In review',
  clinician_review: 'In review',
  revision_requested: 'Revision requested',
  approved: 'Ready to route',
  issued: 'Ready to route',
  sent_to_pharmacy: 'Sent to pharmacy',
  dispensed: 'Dispensed',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
};

// This is the clinic side of dispensing: a coordinator routes a clinician's
// prescription to a pharmacy organization. The pharmacy then sees it in its own
// dispensing queue. Routing requires the destination pharmacy's organization id.
const ConsoleRoutingPage: ConsolePage = () => {
  const { organization, authorizedRequest } = useConsoleAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading prescriptions…');
  const [prescriptions, setPrescriptions] = useState<PharmacyPrescriptionDto[]>([]);
  const [rowBusy, setRowBusy] = useState<string>();
  const [rowMsg, setRowMsg] = useState<Record<string, string>>({});
  const [pharmacyId, setPharmacyId] = useState<Record<string, string>>({});

  const orgId = organization?.id;

  const load = useCallback(async () => {
    if (!orgId) {
      return;
    }
    setState('loading');
    try {
      const list = await authorizedRequest((token) => listClinicPrescriptions(token, orgId));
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

  const route = useCallback(
    async (prescription: PharmacyPrescriptionDto) => {
      const destination = (pharmacyId[prescription.id] ?? '').trim();
      if (!orgId) {
        return;
      }
      if (!destination) {
        setRowMsg((prev) => ({
          ...prev,
          [prescription.id]: 'Enter the destination pharmacy organization id.',
        }));
        return;
      }
      setRowBusy(prescription.id);
      setRowMsg((prev) => ({ ...prev, [prescription.id]: '' }));
      try {
        await authorizedRequest((token) =>
          sendPrescriptionToPharmacy(token, prescription.id, {
            pharmacyId: destination,
            providerOrganizationId: orgId,
          }),
        );
        await load();
      } catch (error) {
        setRowMsg((prev) => ({
          ...prev,
          [prescription.id]: error instanceof Error ? error.message : 'Could not route.',
        }));
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load, orgId, pharmacyId],
  );

  const routable = prescriptions.filter((p) => ROUTABLE_STATUSES.has(p.status) && !p.pharmacyId);
  const history = prescriptions.filter((p) => !ROUTABLE_STATUSES.has(p.status) || Boolean(p.pharmacyId));

  return (
    <ConsoleLayout
      title="Prescription routing"
      eyebrow="Clinic"
      description="Route your clinicians' approved prescriptions to a pharmacy. Once routed, the pharmacy sees the prescription in its dispensing queue. Routing is a regulated action — verify the patient and destination pharmacy before confirming."
    >
      <CapabilityGate capability="telemedicine">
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
              <h2 style={cardTitleStyle}>Ready to route</h2>
              {routable.length === 0 ? (
                <p style={mutedStyle}>
                  Nothing to route. Approved prescriptions from your clinicians will appear here.
                </p>
              ) : (
                <table style={tableStyle}>
                  <thead>
                    <tr>
                      <th style={thStyle}>Patient</th>
                      <th style={thStyle}>Medicine(s)</th>
                      <th style={thStyle}>Destination pharmacy</th>
                      <th style={thStyle}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {routable.map((prescription) => (
                      <tr key={prescription.id}>
                        <td style={tdStyle}>{prescription.patientId.slice(0, 8)}</td>
                        <td style={tdStyle}>
                          {prescription.items.map((item) => item.medicineName).join(', ') || '—'}
                        </td>
                        <td style={tdStyle}>
                          <input
                            style={inputStyle}
                            placeholder="Pharmacy org id"
                            value={pharmacyId[prescription.id] ?? ''}
                            onChange={(e) =>
                              setPharmacyId((prev) => ({ ...prev, [prescription.id]: e.target.value }))
                            }
                          />
                        </td>
                        <td style={tdStyle}>
                          <button
                            type="button"
                            disabled={rowBusy === prescription.id}
                            onClick={() => void route(prescription)}
                            style={primaryButtonStyle}
                          >
                            {rowBusy === prescription.id ? 'Routing…' : 'Send to pharmacy'}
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
                <p style={mutedStyle}>Prescriptions still in review, or already routed, appear here.</p>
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

export default ConsoleRoutingPage;

function statusTagStyle(status: string): CSSProperties {
  const palette: Record<string, { bg: string; fg: string }> = {
    sent_to_pharmacy: { bg: '#E7F0E9', fg: '#1F6E43' },
    dispensed: { bg: '#E7F0E9', fg: '#1F6E43' },
    cancelled: { bg: '#EEE', fg: '#6B746C' },
    rejected: { bg: '#FBE4E1', fg: '#8A2318' },
  };
  const { bg, fg } = palette[status] ?? { bg: '#FDF3E2', fg: '#8A5A18' };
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
const inputStyle: CSSProperties = {
  minHeight: 32,
  padding: '5px 10px',
  border: '1px solid #C7D0C4',
  borderRadius: 6,
  fontSize: 13,
  width: '100%',
  boxSizing: 'border-box',
};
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
