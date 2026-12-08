import { useCallback, useEffect, useState } from 'react';
import { requireAdminApiList, type AuditEventRecord } from '../../lib/admin-api';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import { callAdminApi } from '../../modules/auth/admin-api-session';
import {
  AdminAlert,
  AdminButton,
  AdminFacts,
  AdminPage,
  AdminPanel,
  AdminState,
  formatWhen,
  messageFromUnknown,
  textOrMissing,
} from '../../modules/ui/admin-console';

const AuditPage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [events, setEvents] = useState<AuditEventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const next = await authorizedRequest((token) =>
        callAdminApi(token, async (api) => {
          const rows = await api.audit.list({ limit: 100 });
          return requireAdminApiList<AuditEventRecord>(rows, 'Audit event list');
        }),
      );
      setEvents(next);
    } catch (caught) {
      setEvents([]);
      setError(messageFromUnknown(caught, 'Audit events could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AdminPage
      eyebrow="Administration"
      title="Audit log"
      description="Recent audit events from GET /audit. This page does not invent events."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {error ? <AdminAlert tone="error" message={error} /> : null}
      {loading && events.length === 0 ? <AdminState title="Loading audit events" detail="Waiting for the audit API." /> : null}
      {!loading && !error && events.length === 0 ? (
        <AdminState title="No audit events" detail="The audit log is empty." />
      ) : null}
      {events.map((event) => (
        <AdminPanel key={event.id} title={event.action || event.id} meta={formatWhen(event.createdAt)}>
          <AdminFacts
            items={[
              { label: 'Actor', value: textOrMissing(event.actorId) },
              { label: 'Entity', value: textOrMissing(event.entityType) },
              { label: 'Entity id', value: textOrMissing(event.entityId) },
            ]}
          />
        </AdminPanel>
      ))}
    </AdminPage>
  );
};

AuditPage.requiredRoles = ['admin'];

export default AuditPage;
