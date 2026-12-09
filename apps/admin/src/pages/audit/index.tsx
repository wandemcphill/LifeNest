import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { requireAdminApiList, type AuditEventRecord } from '../../lib/admin-api';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import { callAdminApi } from '../../modules/auth/admin-api-session';
import {
  AdminAlert,
  AdminButton,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  CopyableId,
  StatusBadge,
  formatWhen,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';

const AuditPage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [events, setEvents] = useState<AuditEventRecord[]>([]);
  const [actorId, setActorId] = useState('');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [limit, setLimit] = useState('100');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const load = useCallback(
    async (overrides?: { actorId?: string; entityType?: string; action?: string; limit?: string }) => {
      setLoading(true);
      setError(undefined);
      const qActor = (overrides?.actorId ?? actorId).trim();
      const qEntity = (overrides?.entityType ?? entityType).trim();
      const qAction = (overrides?.action ?? action).trim();
      const parsedLimit = Number(overrides?.limit ?? limit);
      const safeLimit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 500) : 100;

      try {
        const next = await authorizedRequest((token) =>
          callAdminApi(token, async (api) => {
            const rows =
              qActor && !qEntity && !qAction
                ? await api.audit.listByActor(qActor, safeLimit)
                : await api.audit.list({
                    ...(qActor ? { actorId: qActor } : {}),
                    ...(qEntity ? { entityType: qEntity } : {}),
                    ...(qAction ? { action: qAction } : {}),
                    limit: safeLimit,
                  });
            return requireAdminApiList<AuditEventRecord>(rows, 'Audit event list');
          }),
        );
        setEvents([...next]);
      } catch (caught) {
        setEvents([]);
        setError(messageFromUnknown(caught, 'Audit events could not be loaded.'));
      } finally {
        setLoading(false);
      }
    },
    [action, actorId, authorizedRequest, entityType, limit],
  );

  useEffect(() => {
    void load();
  }, [load]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load();
  }

  function onReset() {
    setActorId('');
    setEntityType('');
    setAction('');
    setLimit('100');
    void load({ actorId: '', entityType: '', action: '', limit: '100' });
  }

  return (
    <AdminPage
      title="Audit Log"
      description="Search and inspect immutable administrative, clinical, and financial audit events."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {error ? <AdminAlert tone="error" message={error} /> : null}

      <AdminPanel title="Filter events">
        <form onSubmit={onSubmit} className="ln-form-grid">
          <AdminField label="Actor ID">
            <input
              className="ln-input ln-mono"
              value={actorId}
              onChange={(event) => setActorId(event.target.value)}
              placeholder="Filter by actor"
            />
          </AdminField>
          <AdminField label="Entity type">
            <input
              className="ln-input"
              value={entityType}
              onChange={(event) => setEntityType(event.target.value)}
              placeholder="e.g. hospital, pharmacy, refund"
            />
          </AdminField>
          <AdminField label="Action">
            <input
              className="ln-input ln-mono"
              value={action}
              onChange={(event) => setAction(event.target.value)}
              placeholder="e.g. medical.pharmacy.approved"
            />
          </AdminField>
          <AdminField label="Limit">
            <input
              className="ln-input ln-mono"
              type="number"
              min={1}
              max={500}
              value={limit}
              onChange={(event) => setLimit(event.target.value)}
            />
          </AdminField>
          <div className="ln-toolbar" style={{ marginBottom: 0 }}>
            <AdminButton type="submit" variant="primary" disabled={loading}>
              Apply filters
            </AdminButton>
            <AdminButton variant="ghost" disabled={loading} onClick={onReset}>
              Reset
            </AdminButton>
          </div>
        </form>
      </AdminPanel>

      {loading && events.length === 0 ? (
        <AdminState title="Loading audit log" detail="Retrieving recent audit trail entries." />
      ) : null}

      {!loading && !error && events.length === 0 ? (
        <AdminState
          title="No matching audit events"
          detail="No events matched the current filters or the audit trail is empty."
        />
      ) : null}

      {events.length > 0 ? (
        <>
          <div style={{ marginBottom: 10, color: 'var(--ln-muted)', fontSize: 12, fontWeight: 700 }}>
            {returnedLabel(events.length, 'events')}
          </div>
          <div className="ln-table-wrap">
            <table className="ln-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Actor ID</th>
                  <th>Entity</th>
                  <th>Entity ID</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td className="ln-mono" style={{ whiteSpace: 'nowrap' }}>
                      {formatWhen(event.createdAt)}
                    </td>
                    <td>
                      <StatusBadge
                        status={
                          event.action?.includes('reject') ||
                          event.action?.includes('suspend') ||
                          event.action?.includes('revoke') ||
                          event.action?.includes('fail')
                            ? 'danger'
                            : event.action?.includes('approve') || event.action?.includes('complete')
                              ? 'approved'
                              : 'neutral'
                        }
                        label={event.action || event.id}
                      />
                    </td>
                    <td>
                      {event.actorId ? (
                        <button
                          type="button"
                          className="ln-btn"
                          data-variant="ghost"
                          data-size="sm"
                          onClick={() => {
                            setActorId(event.actorId || '');
                            void load({ actorId: event.actorId || '' });
                          }}
                          title="Filter audit log by this actor"
                        >
                          <span className="ln-mono">{event.actorId}</span>
                        </button>
                      ) : (
                        <span style={{ color: 'var(--ln-muted)' }}>System</span>
                      )}
                    </td>
                    <td>{textOrMissing(event.entityType)}</td>
                    <td>
                      <CopyableId value={event.entityId} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </AdminPage>
  );
};

AuditPage.requiredRoles = ['admin'];

export default AuditPage;
