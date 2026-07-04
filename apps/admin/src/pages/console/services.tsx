import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import type { OrgBooking, OrgBookingStatus, ServiceListing } from '@lifenest/contracts';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import {
  createService,
  listBookings,
  listServices,
  updateBookingStatus,
  updateService,
} from '../../console/console-api';
import {
  CapabilityGate,
  ConsoleLayout,
  consoleCardStyle,
  consoleInputStyle,
  consoleMetricLabelStyle,
  consolePrimaryButtonStyle,
} from '../../console/console-shell';

type LoadState = 'loading' | 'ready' | 'error';

// Mirrors the backend transition graph so the console only offers valid moves.
const NEXT_STATUSES: Record<OrgBookingStatus, OrgBookingStatus[]> = {
  requested: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['paid', 'cancelled', 'no_show'],
  paid: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
  no_show: [],
};

const ConsoleServicesPage: ConsolePage = () => {
  const { organization, authorizedRequest } = useConsoleAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading services…');
  const [services, setServices] = useState<ServiceListing[]>([]);
  const [bookings, setBookings] = useState<OrgBooking[]>([]);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [duration, setDuration] = useState('');
  const [busy, setBusy] = useState(false);
  const [formMsg, setFormMsg] = useState<string>();
  const [rowBusy, setRowBusy] = useState<string>();

  const orgId = organization?.id;

  const load = useCallback(async () => {
    if (!orgId) {
      return;
    }
    setState('loading');
    try {
      const [svc, bk] = await authorizedRequest((token) =>
        Promise.all([listServices(token, orgId), listBookings(token, orgId)]),
      );
      setServices(svc);
      setBookings(bk);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load services.');
    }
  }, [authorizedRequest, orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addService = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!orgId) {
        return;
      }
      const priceNgn = Number(price);
      if (!name.trim() || !Number.isFinite(priceNgn) || priceNgn < 0) {
        setFormMsg('Name and a valid price are required.');
        return;
      }
      setBusy(true);
      setFormMsg(undefined);
      try {
        await authorizedRequest((token) =>
          createService(token, orgId, {
            name: name.trim(),
            priceNgn,
            category: category.trim() || undefined,
            durationMinutes: duration.trim() ? Number(duration) : undefined,
          }),
        );
        setName('');
        setPrice('');
        setCategory('');
        setDuration('');
        setFormMsg('Service added.');
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not add service.');
      } finally {
        setBusy(false);
      }
    },
    [authorizedRequest, category, duration, load, name, orgId, price],
  );

  const toggleActive = useCallback(
    async (service: ServiceListing) => {
      if (!orgId) {
        return;
      }
      setRowBusy(service.id);
      try {
        await authorizedRequest((token) =>
          updateService(token, orgId, service.id, { active: !service.active }),
        );
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not update service.');
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load, orgId],
  );

  const advanceBooking = useCallback(
    async (bookingId: string, status: OrgBookingStatus) => {
      if (!orgId) {
        return;
      }
      setRowBusy(bookingId);
      try {
        await authorizedRequest((token) => updateBookingStatus(token, orgId, bookingId, status));
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not update booking.');
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load, orgId],
  );

  const serviceName = (id: string) => services.find((s) => s.id === id)?.name ?? id.slice(0, 8);

  return (
    <ConsoleLayout
      title="Services & bookings"
      eyebrow="Commerce"
      description="Publish your service catalog and manage incoming bookings. Payments settle over the existing escrow rails."
    >
      <CapabilityGate capability="bookings">
        <section style={consoleCardStyle}>
          <h2 style={cardTitleStyle}>Add a service</h2>
          <form onSubmit={addService} style={formStyle}>
            <label style={{ ...fieldStyle, flex: 2 }}>
              <span style={consoleMetricLabelStyle}>Name</span>
              <input style={consoleInputStyle} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label style={fieldStyle}>
              <span style={consoleMetricLabelStyle}>Price (₦)</span>
              <input
                style={consoleInputStyle}
                type="number"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
            <label style={fieldStyle}>
              <span style={consoleMetricLabelStyle}>Category</span>
              <input
                style={consoleInputStyle}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>
            <label style={fieldStyle}>
              <span style={consoleMetricLabelStyle}>Duration (min)</span>
              <input
                style={consoleInputStyle}
                type="number"
                min="0"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </label>
            <button type="submit" disabled={busy} style={consolePrimaryButtonStyle}>
              {busy ? 'Saving…' : 'Add service'}
            </button>
          </form>
          {formMsg && <p style={{ ...mutedStyle, marginTop: 10 }}>{formMsg}</p>}
        </section>

        <section style={consoleCardStyle}>
          <h2 style={cardTitleStyle}>Service catalog</h2>
          {state === 'loading' && <p style={mutedStyle}>{message}</p>}
          {state === 'error' && (
            <p style={errorStyle} role="alert">
              {message}{' '}
              <button type="button" onClick={() => void load()} style={inlineButtonStyle}>
                Retry
              </button>
            </p>
          )}
          {state === 'ready' &&
            (services.length === 0 ? (
              <p style={mutedStyle}>No services yet. Publish your first service above.</p>
            ) : (
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Service</th>
                    <th style={thStyle}>Category</th>
                    <th style={thStyle}>Price</th>
                    <th style={thStyle}>Status</th>
                    <th style={thStyle}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((service) => (
                    <tr key={service.id}>
                      <td style={tdStyle}>{service.name}</td>
                      <td style={tdStyle}>{service.category}</td>
                      <td style={tdStyle}>₦{service.priceNgn.toLocaleString()}</td>
                      <td style={tdStyle}>
                        <span style={service.active ? activeTagStyle : inactiveTagStyle}>
                          {service.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <button
                          type="button"
                          disabled={rowBusy === service.id}
                          onClick={() => void toggleActive(service)}
                          style={smallButtonStyle}
                        >
                          {service.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
        </section>

        <section style={consoleCardStyle}>
          <h2 style={cardTitleStyle}>Bookings</h2>
          {state === 'ready' &&
            (bookings.length === 0 ? (
              <p style={mutedStyle}>No bookings yet.</p>
            ) : (
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Service</th>
                    <th style={thStyle}>Scheduled</th>
                    <th style={thStyle}>Amount</th>
                    <th style={thStyle}>Status</th>
                    <th style={thStyle}>Advance</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((booking) => {
                    const next = NEXT_STATUSES[booking.status];
                    return (
                      <tr key={booking.id}>
                        <td style={tdStyle}>{serviceName(booking.serviceListingId)}</td>
                        <td style={tdStyle}>{formatDateTime(booking.scheduledFor)}</td>
                        <td style={tdStyle}>₦{booking.amountNgn.toLocaleString()}</td>
                        <td style={tdStyle}>
                          <span style={statusTagStyle}>{booking.status.replace(/_/g, ' ')}</span>
                        </td>
                        <td style={tdStyle}>
                          {next.length === 0 ? (
                            <span style={mutedStyle}>—</span>
                          ) : (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {next.map((status) => (
                                <button
                                  key={status}
                                  type="button"
                                  disabled={rowBusy === booking.id}
                                  onClick={() => void advanceBooking(booking.id, status)}
                                  style={smallButtonStyle}
                                >
                                  {status.replace(/_/g, ' ')}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ))}
        </section>
      </CapabilityGate>
    </ConsoleLayout>
  );
};

export default ConsoleServicesPage;

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toISOString().slice(0, 16).replace('T', ' ');
}

const cardTitleStyle: CSSProperties = { margin: '0 0 12px', fontSize: 17, fontWeight: 800 };
const formStyle: CSSProperties = { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' };
const fieldStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  flex: 1,
  minWidth: 130,
};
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
const smallButtonStyle: CSSProperties = {
  minHeight: 30,
  padding: '4px 10px',
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  textTransform: 'capitalize',
};
const activeTagStyle: CSSProperties = {
  padding: '2px 8px',
  borderRadius: 999,
  background: '#E7F0E9',
  color: '#1F6E43',
  fontSize: 11,
  fontWeight: 800,
};
const inactiveTagStyle: CSSProperties = {
  padding: '2px 8px',
  borderRadius: 999,
  background: '#EEE',
  color: '#6B746C',
  fontSize: 11,
  fontWeight: 800,
};
const statusTagStyle: CSSProperties = {
  padding: '2px 8px',
  borderRadius: 999,
  background: '#EAF2EC',
  color: '#40493F',
  fontSize: 11,
  fontWeight: 800,
  textTransform: 'capitalize',
};
