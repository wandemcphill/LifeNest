import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import { callAdminApi } from '../../modules/auth/admin-api-session';
import { requireAdminApiList } from '../../lib/admin-api';
import {
  AdminAlert,
  AdminButton,
  AdminFacts,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminToolbar,
  formatWhen,
  messageFromUnknown,
  textOrMissing,
} from '../../modules/ui/admin-console';
import type { LabApprovalRecord, LabReviewAction } from '../../lib/admin-api';

const statusFilters = ['', 'submitted', 'in_review', 'approved', 'rejected', 'suspended'] as const;

const actionsByStatus: Record<string, readonly LabReviewAction[]> = {
  submitted: ['review', 'reject', 'suspend'],
  in_review: ['approve', 'reject', 'suspend'],
  approved: ['suspend'],
  rejected: [],
  suspended: ['review', 'reject'],
};

const actionLabel: Record<LabReviewAction, string> = {
  review: 'Start review',
  approve: 'Approve',
  reject: 'Reject',
  suspend: 'Suspend',
};

const LaboratoriesPage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [statusFilter, setStatusFilter] = useState('');
  const [labs, setLabs] = useState<LabApprovalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [actionNotice, setActionNotice] = useState<string>();
  const [busyId, setBusyId] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);
    try {
      const next = await authorizedRequest((token) =>
        callAdminApi(token, async (api) => {
          const rows = await api.laboratories.list(statusFilter ? { status: statusFilter } : {});
          return requireAdminApiList<LabApprovalRecord>(rows, 'Laboratory list');
        }),
      );
      setLabs(next);
    } catch (error) {
      setLabs([]);
      setLoadError(messageFromUnknown(error, 'Laboratory list could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function applyAction(id: string, action: LabReviewAction) {
    setBusyId(id);
    setActionError(undefined);
    setActionNotice(undefined);
    try {
      const updated = await authorizedRequest((token) =>
        callAdminApi(token, (api) => {
          switch (action) {
            case 'review':
              return api.laboratories.beginReview(id);
            case 'approve':
              return api.laboratories.approve(id);
            case 'reject':
              return api.laboratories.reject(id);
            case 'suspend':
              return api.laboratories.suspend(id);
          }
        }),
      );
      if (!updated?.id) {
        throw new Error('Laboratory review response did not include a laboratory.');
      }
      setLabs((current) =>
        current
          .map((lab) => (lab.id === id ? updated : lab))
          .filter((lab) => !statusFilter || (lab.verificationStatus || lab.status) === statusFilter),
      );
      setActionNotice(`${actionLabel[action]} completed for ${updated.name || updated.id}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Laboratory review action failed.'));
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <AdminPage
      eyebrow="Medical review"
      title="Laboratories"
      description="Laboratory records and review actions come from the medical laboratory APIs. Counts below are the rows returned by the latest request."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      <AdminToolbar>
        {statusFilters.map((filter) => (
          <AdminButton
            key={filter || 'all'}
            tone={statusFilter === filter ? 'selected' : 'default'}
            onClick={() => setStatusFilter(filter)}
          >
            {filter || 'All'}
          </AdminButton>
        ))}
      </AdminToolbar>
      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {actionNotice ? <AdminAlert tone="success" message={actionNotice} /> : null}
      {loading && labs.length === 0 ? <AdminState title="Loading laboratories" detail="Waiting for the medical API." /> : null}
      {!loading && !loadError && labs.length === 0 ? (
        <AdminState title="No laboratories returned" detail="The laboratory list is empty for this filter." />
      ) : null}
      {labs.map((lab) => {
        const status = lab.verificationStatus || lab.status || '';
        const actions = actionsByStatus[status] ?? [];
        const busy = busyId === lab.id;
        return (
          <AdminPanel key={lab.id} title={lab.name || lab.id} meta={status || 'unknown'}>
            <AdminFacts
              items={[
                { label: 'Address', value: textOrMissing(lab.address) },
                { label: 'Tests', value: lab.tests?.length ? lab.tests.join(', ') : 'Not provided' },
                { label: 'Updated', value: formatWhen(lab.updatedAt) },
              ]}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              {actions.length === 0 ? (
                <span style={{ color: '#647067', fontSize: 13 }}>
                  No review transition is available from {textOrMissing(status)}.
                </span>
              ) : null}
              {actions.map((action) => (
                <AdminButton key={action} disabled={Boolean(busyId)} onClick={() => void applyAction(lab.id, action)}>
                  {busy ? 'Working...' : actionLabel[action]}
                </AdminButton>
              ))}
            </div>
          </AdminPanel>
        );
      })}
    </AdminPage>
  );
};

LaboratoriesPage.requiredRoles = ['admin'];

export default LaboratoriesPage;
