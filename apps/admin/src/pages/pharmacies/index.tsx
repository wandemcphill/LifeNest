import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import { callAdminApi } from '../../modules/auth/admin-api-session';
import { requireAdminApiList } from '../../lib/admin-api';
import {
  AdminAlert,
  AdminButton,
  AdminConfirmDialog,
  AdminFacts,
  AdminPage,
  AdminPanel,
  AdminState,
  ClinicalReviewNav,
  CopyableId,
  StatusBadge,
  formatWhen,
  humanizeStatus,
  messageFromUnknown,
  returnedLabel,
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

const DESTRUCTIVE_ACTIONS = new Set<PharmacyReviewAction>(['reject', 'suspend', 'revoke', 'expire']);

const PharmaciesPage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<PharmacyVerificationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [detailById, setDetailById] = useState<Record<string, PharmacyVerificationRecord>>({});
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [actionNotice, setActionNotice] = useState<string>();
  const [busyKey, setBusyKey] = useState<string>();
  const [confirmState, setConfirmState] = useState<{
    id: string;
    label: string;
    action: PharmacyReviewAction;
  }>();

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
    setBusyKey(`${id}:${action}`);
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
      setDetailById((current) => ({ ...current, [id]: { ...current[id], ...updated } }));
      setActionNotice(`${actionLabel[action]} completed for ${updated.pharmacyId || updated.id}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Pharmacy review action failed.'));
    } finally {
      setBusyKey(undefined);
      setConfirmState(undefined);
    }
  }

  async function inspectPharmacy(id: string) {
    setSelectedId(id);
    setBusyKey(`${id}:detail`);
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
      setBusyKey(undefined);
    }
  }

  const query = search.trim().toLowerCase();
  const filtered = query
    ? rows.filter((r) =>
        [r.id, r.pharmacyId, r.jurisdiction, r.premisesLicense].filter(Boolean).join(' ').toLowerCase().includes(query),
      )
    : rows;

  const activeRow = (selectedId && detailById[selectedId]) || rows.find((row) => row.id === selectedId);
  const activeStatus = activeRow ? activeRow.verificationStatus || activeRow.status || '' : '';

  return (
    <AdminPage
      title="Pharmacies"
      description="Audit pharmacy premises and superintendent licenses, NAFDAC numbers, and verification lifecycle transitions."
      subnav={<ClinicalReviewNav active="pharmacies" />}
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {actionNotice ? <AdminAlert tone="success" message={actionNotice} /> : null}

      <AdminPanel>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div className="ln-toolbar" style={{ marginBottom: 0 }}>
            {statusFilters.map((filter) => (
              <AdminButton
                key={filter || 'all'}
                size="sm"
                tone={statusFilter === filter ? 'selected' : 'default'}
                onClick={() => setStatusFilter(filter)}
              >
                {filter ? humanizeStatus(filter) : 'All statuses'}
              </AdminButton>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              className="ln-input"
              style={{ width: 220, minHeight: 34 }}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filter pharmacy or jurisdiction..."
              aria-label="Filter pharmacy verifications"
            />
            <span style={{ color: 'var(--ln-muted)', fontSize: 12, fontWeight: 700 }}>
              {returnedLabel(filtered.length, 'verifications')}
            </span>
          </div>
        </div>
      </AdminPanel>

      {loading && rows.length === 0 ? (
        <AdminState title="Loading pharmacies" detail="Waiting for the pharmacy verification API." />
      ) : null}

      {!loading && !loadError && filtered.length === 0 ? (
        <AdminState
          title="No pharmacy verifications returned"
          detail="The verification list is empty for this filter."
        />
      ) : null}

      {filtered.length > 0 ? (
        <div className="ln-split">
          <div className="ln-table-wrap">
            <table className="ln-table">
              <thead>
                <tr>
                  <th>Pharmacy</th>
                  <th>Jurisdiction</th>
                  <th>Discovery</th>
                  <th>Status</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const selected = row.id === selectedId;
                  return (
                    <tr key={row.id} data-selected={selected ? 'true' : 'false'}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{row.pharmacyId || row.id}</div>
                        <div className="ln-mono" style={{ color: 'var(--ln-muted)', marginTop: 2 }}>
                          {row.id}
                        </div>
                      </td>
                      <td>{textOrMissing(row.jurisdiction)}</td>
                      <td>
                        <StatusBadge
                          status={row.discoveryEligible ? 'approved' : 'neutral'}
                          label={row.discoveryEligible ? 'Eligible' : 'Not eligible'}
                        />
                      </td>
                      <td>
                        <StatusBadge status={row.verificationStatus || row.status} />
                      </td>
                      <td>
                        <AdminButton
                          size="sm"
                          tone={selected ? 'selected' : 'default'}
                          disabled={busyKey === `${row.id}:detail`}
                          onClick={() => void inspectPharmacy(row.id)}
                        >
                          {busyKey === `${row.id}:detail` ? 'Loading...' : selected ? 'Selected' : 'Inspect'}
                        </AdminButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ln-split-sticky">
            {activeRow ? (
              <AdminPanel
                title={activeRow.pharmacyId || activeRow.id}
                meta={`Updated ${formatWhen(activeRow.updatedAt)}`}
                actions={<StatusBadge status={activeStatus} />}
              >
                {detailErrors[activeRow.id] ? (
                  <AdminAlert tone="error" message={detailErrors[activeRow.id]} />
                ) : null}

                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ln-muted)', textTransform: 'uppercase' }}>
                    Verification ID
                  </div>
                  <CopyableId value={activeRow.id} />
                </div>

                <h3 style={{ margin: '12px 0 8px', fontSize: 13, color: 'var(--ln-ink)' }}>
                  Regulatory &amp; Licensing
                </h3>
                <AdminFacts
                  items={[
                    { label: 'Premises license', value: textOrMissing(activeRow.premisesLicense), mono: true },
                    {
                      label: 'Superintendent license',
                      value: textOrMissing(activeRow.superintendentPharmacistLicense),
                      mono: true,
                    },
                    {
                      label: 'NAFDAC numbers',
                      value: activeRow.nafdacRegistrationNumbers?.length
                        ? activeRow.nafdacRegistrationNumbers.join(', ')
                        : 'Not provided',
                      mono: true,
                    },
                    { label: 'Jurisdiction', value: textOrMissing(activeRow.jurisdiction) },
                    { label: 'Expires', value: formatWhen(activeRow.expiresAt) },
                  ]}
                />

                <h3 style={{ margin: '16px 0 8px', fontSize: 13, color: 'var(--ln-ink)' }}>
                  Compliance &amp; Lifecycle
                </h3>
                <AdminFacts
                  items={[
                    { label: 'Submitted by', value: textOrMissing(activeRow.submittedBy), mono: true },
                    { label: 'Fulfillment', value: textOrMissing(activeRow.fulfillmentStatus) },
                    { label: 'Appeal state', value: textOrMissing(activeRow.appealState) },
                    {
                      label: 'Discovery',
                      value:
                        activeRow.discoveryEligible === true
                          ? 'Eligible'
                          : activeRow.discoveryEligible === false
                            ? 'Not eligible'
                            : 'Not provided',
                    },
                    { label: 'Approved', value: formatWhen(activeRow.approvedAt) },
                    { label: 'Suspended', value: formatWhen(activeRow.suspendedAt) },
                    { label: 'Suspension reason', value: textOrMissing(activeRow.suspensionReason) },
                    { label: 'Revoked', value: formatWhen(activeRow.revokedAt) },
                    { label: 'Revocation reason', value: textOrMissing(activeRow.revocationReason) },
                    {
                      label: 'Review history',
                      value: activeRow.reviewHistory?.length
                        ? activeRow.reviewHistory
                            .map((entry) => entry.status)
                            .filter((entryStatus): entryStatus is string => Boolean(entryStatus))
                            .join(' -> ')
                        : 'None returned',
                    },
                  ]}
                />

                <div
                  className="ln-toolbar"
                  style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--ln-border)', marginBottom: 0 }}
                >
                  {(() => {
                    const actions = actionsByStatus[activeStatus] ?? [];
                    if (actions.length === 0) {
                      return (
                        <span style={{ color: 'var(--ln-muted)', fontSize: 13 }}>
                          No review transition is available from {humanizeStatus(activeStatus)}.
                        </span>
                      );
                    }
                    return actions.map((action) => {
                      const isDestructive = DESTRUCTIVE_ACTIONS.has(action);
                      return (
                        <AdminButton
                          key={action}
                          size="sm"
                          variant={action === 'approve' ? 'primary' : isDestructive ? 'danger' : 'default'}
                          disabled={Boolean(busyKey)}
                          onClick={() => {
                            if (isDestructive) {
                              setConfirmState({
                                id: activeRow.id,
                                label: activeRow.pharmacyId || activeRow.id,
                                action,
                              });
                            } else {
                              void applyAction(activeRow.id, action);
                            }
                          }}
                        >
                          {busyKey === `${activeRow.id}:${action}` ? 'Working...' : actionLabel[action]}
                        </AdminButton>
                      );
                    });
                  })()}
                </div>
              </AdminPanel>
            ) : (
              <AdminState
                title="Select a pharmacy verification"
                detail="Choose a row on the left to inspect regulatory licenses and apply review transitions."
              />
            )}
          </div>
        </div>
      ) : null}

      <AdminConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState ? `${actionLabel[confirmState.action]} pharmacy verification?` : ''}
        detail={
          confirmState
            ? `This will mark pharmacy ${confirmState.label} as ${confirmState.action} and affect pharmacy discovery and fulfillment eligibility.`
            : ''
        }
        confirmLabel={confirmState ? actionLabel[confirmState.action] : 'Confirm'}
        destructive
        busy={Boolean(busyKey)}
        onCancel={() => setConfirmState(undefined)}
        onConfirm={() => {
          if (confirmState) {
            void applyAction(confirmState.id, confirmState.action);
          }
        }}
      />
    </AdminPage>
  );
};

PharmaciesPage.requiredRoles = ['admin'];

export default PharmaciesPage;
