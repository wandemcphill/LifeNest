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
  rejected: ['resubmit'],
  suspended: ['review', 'reject', 'revoke'],
  revoked: ['review'],
  expired: ['review', 'resubmit'],
};

const actionLabel: Record<PharmacyReviewAction, string> = {
  review: 'Start review',
  approve: 'Approve',
  reject: 'Reject',
  suspend: 'Suspend',
  revoke: 'Revoke',
  expire: 'Expire',
  resubmit: 'Resubmit',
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
  const [detailById, setDetailById] = useState<Record<string, PharmacyVerificationRecord>>({});
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});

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
            case 'resubmit':
              return api.pharmacies.resubmit(id);
          }
        }),
      );
      if (!updated?.id) {
        throw new Error('Pharmacy review response did not include a verification.');
      }
      setRows((current) =>
        current
          .map((row) => (row.id === id ? { ...row, ...updated } : row))
          .filter((row) => !statusFilter || (row.verificationStatus || row.status) === statusFilter),
      );
      setDetailById((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      setActionNotice(`${actionLabel[action]} completed for ${updated.pharmacyId || updated.id}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Pharmacy review action failed.'));
    } finally {
      setBusyId(undefined);
    }
  }

  async function loadDetail(id: string) {
    setBusyId(id);
    setDetailErrors((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    try {
      const detail = await authorizedRequest((token) =>
        callAdminApi(token, async (api) => {
          const record = await api.pharmacies.get(id);
          if (!record?.id) {
            throw new Error('Pharmacy detail response did not include a verification.');
          }
          return record;
        }),
      );
      setDetailById((current) => ({ ...current, [id]: detail }));
    } catch (error) {
      setDetailErrors((current) => ({
        ...current,
        [id]: messageFromUnknown(error, 'Pharmacy detail could not be loaded.'),
      }));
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
        const detail = detailById[row.id];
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
              <AdminButton disabled={Boolean(busyId)} onClick={() => void loadDetail(row.id)}>
                {busy ? 'Working...' : 'Load detail'}
              </AdminButton>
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
            {detailErrors[row.id] ? <AdminAlert tone="error" message={detailErrors[row.id]} /> : null}
            {detail ? (
              <div style={{ marginTop: 12 }}>
                <AdminFacts
                  items={[
                    { label: 'Detail id', value: textOrMissing(detail.id) },
                    { label: 'Pharmacy', value: textOrMissing(detail.pharmacyId) },
                    { label: 'Submitted by', value: textOrMissing(detail.submittedBy) },
                    { label: 'Status', value: textOrMissing(detail.verificationStatus || detail.status) },
                    { label: 'Premises license', value: textOrMissing(detail.premisesLicense) },
                    {
                      label: 'Superintendent license',
                      value: textOrMissing(detail.superintendentPharmacistLicense),
                    },
                    {
                      label: 'NAFDAC numbers',
                      value: detail.nafdacRegistrationNumbers?.length
                        ? detail.nafdacRegistrationNumbers.join(', ')
                        : 'none returned',
                    },
                    { label: 'Jurisdiction', value: textOrMissing(detail.jurisdiction) },
                    { label: 'Fulfillment', value: textOrMissing(detail.fulfillmentStatus) },
                    { label: 'Appeal', value: textOrMissing(detail.appealState) },
                    { label: 'Expires', value: formatWhen(detail.expiresAt) },
                    { label: 'Approved', value: formatWhen(detail.approvedAt) },
                    { label: 'Suspended', value: formatWhen(detail.suspendedAt) },
                    { label: 'Suspension reason', value: textOrMissing(detail.suspensionReason) },
                    { label: 'Revoked', value: formatWhen(detail.revokedAt) },
                    { label: 'Revocation reason', value: textOrMissing(detail.revocationReason) },
                    { label: 'Invalidated', value: formatWhen(detail.invalidatedAt) },
                    {
                      label: 'Review statuses',
                      value: detail.reviewHistory?.length
                        ? detail.reviewHistory
                            .map((entry) => entry.status)
                            .filter((entryStatus): entryStatus is string => Boolean(entryStatus))
                            .join(', ') || 'none returned'
                        : 'none returned',
                    },
                    {
                      label: 'Discovery',
                      value:
                        detail.discoveryEligible === true
                          ? 'Eligible'
                          : detail.discoveryEligible === false
                            ? 'Not eligible'
                            : 'Not provided',
                    },
                    { label: 'Created', value: formatWhen(detail.createdAt) },
                    { label: 'Updated', value: formatWhen(detail.updatedAt) },
                  ]}
                />
              </div>
            ) : null}
          </AdminPanel>
        );
      })}
    </AdminPage>
  );
};

PharmaciesPage.requiredRoles = ['admin'];

export default PharmaciesPage;
