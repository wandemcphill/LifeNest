import { useCallback, useEffect, useState } from 'react';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import {
  getHospitalApproval,
  hospitalActionsForStatus,
  listHospitalApprovals,
  reviewHospitalApproval,
  type HospitalApprovalRecord,
} from '../../modules/hospitals/hospital-approvals';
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
import type { AdminHospitalReviewAction } from '../../types/admin-api';

const statusFilters = [
  { label: 'All statuses', value: '' },
  { label: 'Submitted', value: 'submitted' },
  { label: 'In review', value: 'in_review' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Suspended', value: 'suspended' },
] as const;

const actionLabel: Record<AdminHospitalReviewAction, string> = {
  review: 'Start review',
  approve: 'Approve',
  reject: 'Reject',
  suspend: 'Suspend',
};

const HospitalsPage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [hospitals, setHospitals] = useState<HospitalApprovalRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [detailById, setDetailById] = useState<Record<string, HospitalApprovalRecord>>({});
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [actionNotice, setActionNotice] = useState<string>();
  const [busyKey, setBusyKey] = useState<string>();
  const [confirmState, setConfirmState] = useState<{
    id: string;
    name: string;
    action: AdminHospitalReviewAction;
  }>();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);

    try {
      const next = await authorizedRequest((token) =>
        listHospitalApprovals(token, statusFilter || undefined),
      );
      setHospitals(next);
    } catch (error) {
      setHospitals([]);
      setLoadError(messageFromUnknown(error, 'Hospital list could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function applyAction(id: string, action: AdminHospitalReviewAction) {
    setBusyKey(`${id}:${action}`);
    setActionError(undefined);
    setActionNotice(undefined);

    try {
      const updated = await authorizedRequest((token) => reviewHospitalApproval(token, id, action));

      if (!updated?.id) {
        throw new Error('Hospital review response did not include a hospital.');
      }

      setHospitals((current) =>
        current
          .map((hospital) => (hospital.id === id ? updated : hospital))
          .filter((hospital) => !statusFilter || hospital.verificationStatus === statusFilter),
      );
      setDetailById((current) => ({ ...current, [id]: updated }));
      setActionNotice(`${actionLabel[action]} completed for ${updated.name || updated.id}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Hospital review action failed.'));
    } finally {
      setBusyKey(undefined);
      setConfirmState(undefined);
    }
  }

  async function inspectHospital(id: string) {
    setSelectedId(id);
    setBusyKey(`${id}:detail`);
    setDetailErrors((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    try {
      const detail = await authorizedRequest((token) => getHospitalApproval(token, id));
      setDetailById((current) => ({ ...current, [id]: detail }));
    } catch (error) {
      setDetailErrors((current) => ({
        ...current,
        [id]: messageFromUnknown(error, 'Hospital detail could not be loaded.'),
      }));
    } finally {
      setBusyKey(undefined);
    }
  }

  const query = search.trim().toLowerCase();
  const filtered = query
    ? hospitals.filter((h) =>
        [h.id, h.name, h.address, ...(h.services || [])].filter(Boolean).join(' ').toLowerCase().includes(query),
      )
    : hospitals;

  const activeHospital =
    (selectedId && detailById[selectedId]) || hospitals.find((hospital) => hospital.id === selectedId);

  return (
    <AdminPage
      title="Hospitals"
      description="Inspect hospital facility records, verify services, and manage directory approval states."
      subnav={<ClinicalReviewNav active="hospitals" />}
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
                key={filter.value || 'all'}
                size="sm"
                tone={statusFilter === filter.value ? 'selected' : 'default'}
                onClick={() => setStatusFilter(filter.value)}
              >
                {filter.label}
              </AdminButton>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              className="ln-input"
              style={{ width: 230, minHeight: 34 }}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filter name, address, service..."
              aria-label="Filter hospitals"
            />
            <span style={{ color: 'var(--ln-muted)', fontSize: 12, fontWeight: 700 }}>
              {returnedLabel(filtered.length, filtered.length === 1 ? 'hospital' : 'hospitals')}
            </span>
          </div>
        </div>
      </AdminPanel>

      {loading && hospitals.length === 0 ? (
        <AdminState title="Loading hospitals" detail="Reading the medical hospital directory." />
      ) : null}

      {!loading && !loadError && filtered.length === 0 ? (
        <AdminState title="No hospitals returned" detail="This filter did not return any hospital records." />
      ) : null}

      {filtered.length > 0 ? (
        <div className="ln-split">
          <div className="ln-table-wrap">
            <table className="ln-table">
              <thead>
                <tr>
                  <th>Hospital</th>
                  <th>Address</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((hospital) => {
                  const selected = hospital.id === selectedId;
                  return (
                    <tr key={hospital.id} data-selected={selected ? 'true' : 'false'}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{textOrMissing(hospital.name)}</div>
                        <div className="ln-mono" style={{ color: 'var(--ln-muted)', marginTop: 2 }}>
                          {hospital.id}
                        </div>
                      </td>
                      <td>{textOrMissing(hospital.address)}</td>
                      <td>
                        <StatusBadge status={hospital.verificationStatus || hospital.status} />
                      </td>
                      <td>
                        <AdminButton
                          size="sm"
                          tone={selected ? 'selected' : 'default'}
                          disabled={busyKey === `${hospital.id}:detail`}
                          onClick={() => void inspectHospital(hospital.id)}
                        >
                          {busyKey === `${hospital.id}:detail`
                            ? 'Loading...'
                            : selected
                              ? 'Selected'
                              : 'Inspect'}
                        </AdminButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ln-split-sticky">
            {activeHospital ? (
              <AdminPanel
                title={textOrMissing(activeHospital.name)}
                meta={`Updated ${formatWhen(activeHospital.updatedAt)}`}
                actions={<StatusBadge status={activeHospital.verificationStatus || activeHospital.status} />}
              >
                {detailErrors[activeHospital.id] ? (
                  <AdminAlert tone="error" message={detailErrors[activeHospital.id]} />
                ) : null}

                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ln-muted)', textTransform: 'uppercase' }}>
                    Hospital ID
                  </div>
                  <CopyableId value={activeHospital.id} />
                </div>

                <AdminFacts
                  items={[
                    { label: 'Address', value: textOrMissing(activeHospital.address) },
                    {
                      label: 'Services',
                      value: activeHospital.services?.length
                        ? activeHospital.services.join(', ')
                        : 'Not provided',
                    },
                    { label: 'Created', value: formatWhen(activeHospital.createdAt) },
                    { label: 'Updated', value: formatWhen(activeHospital.updatedAt) },
                  ]}
                />

                <div
                  className="ln-toolbar"
                  style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--ln-border)', marginBottom: 0 }}
                >
                  {(() => {
                    const actions = hospitalActionsForStatus(activeHospital.verificationStatus);
                    if (actions.length === 0) {
                      return (
                        <span style={{ color: 'var(--ln-muted)', fontSize: 13 }}>
                          No review transition is available from{' '}
                          {humanizeStatus(activeHospital.verificationStatus)}.
                        </span>
                      );
                    }
                    return actions.map((action) => {
                      const isDestructive = action === 'reject' || action === 'suspend';
                      return (
                        <AdminButton
                          key={action}
                          size="sm"
                          variant={action === 'approve' ? 'primary' : isDestructive ? 'danger' : 'default'}
                          disabled={Boolean(busyKey)}
                          onClick={() => {
                            if (isDestructive) {
                              setConfirmState({
                                id: activeHospital.id,
                                name: activeHospital.name || activeHospital.id,
                                action,
                              });
                            } else {
                              void applyAction(activeHospital.id, action);
                            }
                          }}
                        >
                          {busyKey === `${activeHospital.id}:${action}` ? 'Working...' : actionLabel[action]}
                        </AdminButton>
                      );
                    });
                  })()}
                </div>
              </AdminPanel>
            ) : (
              <AdminState
                title="Select a hospital"
                detail="Choose a hospital row on the left to inspect its full record and run review transitions."
              />
            )}
          </div>
        </div>
      ) : null}

      <AdminConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState ? `${actionLabel[confirmState.action]} hospital?` : ''}
        detail={
          confirmState
            ? `This will ${confirmState.action} ${confirmState.name} and update its directory approval status.`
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

HospitalsPage.requiredRoles = ['admin'];

export default HospitalsPage;
