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
import type { PharmacyReviewAction, PharmacyVerificationRecord } from '../../lib/admin-api';

const statusFilters = ['', 'submitted', 'in_review', 'approved', 'rejected', 'suspended', 'revoked', 'expired'] as const;

const actionsByStatus: Record<string, readonly PharmacyReviewAction[]> = {
  submitted: ['review', 'reject', 'suspend'],
  in_review: ['approve', 'reject', 'suspend'],
  approved: ['suspend', 'revoke', 'expire'],
  rejected: [],
  suspended: ['review', 'reject', 'revoke'],
  revoked: ['review'],
  expired: ['review'],
};

const actionLabel: Record<PharmacyReviewAction, string> = {
  review: 'Start review',
  approve: 'Approve',
  reject: 'Reject',
  suspend: 'Suspend',
  revoke: 'Revoke',
  expire: 'Expire',
};

const PharmaciesPage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [statusFilter, setStatusFilter] = useState('');
  const [rows, setRows] = useState<PharmacyVerificationRecord[]>([]);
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
          const listed = await api.pharmacies.list(statusFilter ? { status: statusFilter } : {});
          return requireAdminApiList<PharmacyVerificationRecord>(listed, 'Pharmacy verification list');
        }),
      );
      setRows(next);
    } catch (error) {
      setRows([]);
      setLoadError(messageFromUnknown(error, 'Pharmacy verification list could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function applyAction(id: string, action: PharmacyReviewAction) {
    setBusyId(id);
    setActionError(undefined);
    setActionNotice(undefined);
    try {
      const updated = await authorizedRequest((token) =>
        callAdminApi(token, (api) => {
          switch (action) {
            case 'review':
              return api.pharmacies.beginReview(id);
            case 'approve':
              return api.pharmacies.approve(id);
            case 'reject':
              return api.pharmacies.reject(id);
            case 'suspend':
              return api.pharmacies.suspend(id);
            case 'revoke':
              return api.pharmacies.revoke(id);
            case 'expire':
              return api.pharmacies.expire(id);
          }
        }),
      );
      if (!updated?.id) {
        throw new Error('Pharmacy review response did not include a verification.');
      }
      setRows((current) =>
        current
          .map((row) => (row.id === id ? updated : row))
          .filter((row) => !statusFilter || (row.verificationStatus || row.status) === statusFilter),
      );
      setActionNotice(`${actionLabel[action]} completed for ${updated.pharmacyId || updated.id}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Pharmacy review action failed.'));
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <AdminPage
      eyebrow="Medical review"
      title="Pharmacies"
      description="Pharmacy verification records and review actions come from the medical pharmacy APIs. This page does not add treatment or product-claim text."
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
      {loading && rows.length === 0 ? <AdminState title="Loading pharmacies" detail="Waiting for the medical API." /> : null}
      {!loading && !loadError && rows.length === 0 ? (
        <AdminState title="No pharmacy verifications returned" detail="The verification list is empty for this filter." />
      ) : null}
      {rows.map((row) => {
        const status = row.verificationStatus || row.status || '';
        const actions = actionsByStatus[status] ?? [];
        const busy = busyId === row.id;
        return (
          <AdminPanel key={row.id} title={row.pharmacyId || row.id} meta={status || 'unknown'}>
            <AdminFacts
              items={[
                { label: 'Verification', value: row.id },
                { label: 'Jurisdiction', value: textOrMissing(row.jurisdiction) },
                { label: 'Discovery', value: row.discoveryEligible ? 'Eligible' : 'Not eligible' },
                { label: 'Updated', value: formatWhen(row.updatedAt) },
              ]}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              {actions.length === 0 ? (
                <span style={{ color: '#647067', fontSize: 13 }}>
                  No review transition is available from {textOrMissing(status)}.
                </span>
              ) : null}
              {actions.map((action) => (
                <AdminButton key={action} disabled={Boolean(busyId)} onClick={() => void applyAction(row.id, action)}>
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

PharmaciesPage.requiredRoles = ['admin'];

export default PharmaciesPage;
