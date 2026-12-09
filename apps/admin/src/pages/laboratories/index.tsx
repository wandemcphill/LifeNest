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
  const [search, setSearch] = useState('');
  const [labs, setLabs] = useState<LabApprovalRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [detailById, setDetailById] = useState<Record<string, LabApprovalRecord>>({});
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [actionNotice, setActionNotice] = useState<string>();
  const [busyKey, setBusyKey] = useState<string>();
  const [confirmState, setConfirmState] = useState<{
    id: string;
    name: string;
    action: LabReviewAction;
  }>();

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
    setBusyKey(`${id}:${action}`);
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
      setDetailById((current) => ({ ...current, [id]: updated }));
      setActionNotice(`${actionLabel[action]} completed for ${updated.name || updated.id}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Laboratory review action failed.'));
    } finally {
      setBusyKey(undefined);
      setConfirmState(undefined);
    }
  }

  async function inspectLab(id: string) {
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
          const record = await api.laboratories.get(id);
          if (!record?.id) {
            throw new Error('Laboratory detail response did not include a laboratory.');
          }
          return record;
        }),
      );
      setDetailById((current) => ({ ...current, [id]: detail }));
    } catch (error) {
      setDetailErrors((current) => ({
        ...current,
        [id]: messageFromUnknown(error, 'Laboratory detail could not be loaded.'),
      }));
    } finally {
      setBusyKey(undefined);
    }
  }

  const query = search.trim().toLowerCase();
  const filtered = query
    ? labs.filter((lab) =>
        [lab.id, lab.name, lab.address, ...(lab.tests || [])].filter(Boolean).join(' ').toLowerCase().includes(query),
      )
    : labs;

  const activeLab = (selectedId && detailById[selectedId]) || labs.find((lab) => lab.id === selectedId);
  const activeStatus = activeLab ? activeLab.verificationStatus || activeLab.status || '' : '';

  return (
    <AdminPage
      title="Laboratories"
      description="Inspect diagnostic laboratory records, offered tests, and approval transitions."
      subnav={<ClinicalReviewNav active="laboratories" />}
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
              style={{ width: 230, minHeight: 34 }}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filter name, address, test..."
              aria-label="Filter laboratories"
            />
            <span style={{ color: 'var(--ln-muted)', fontSize: 12, fontWeight: 700 }}>
              {returnedLabel(filtered.length, filtered.length === 1 ? 'laboratory' : 'laboratories')}
            </span>
          </div>
        </div>
      </AdminPanel>

      {loading && labs.length === 0 ? (
        <AdminState title="Loading laboratories" detail="Waiting for the medical laboratory API." />
      ) : null}

      {!loading && !loadError && filtered.length === 0 ? (
        <AdminState title="No laboratories returned" detail="The laboratory list is empty for this filter." />
      ) : null}

      {filtered.length > 0 ? (
        <div className="ln-split">
          <div className="ln-table-wrap">
            <table className="ln-table">
              <thead>
                <tr>
                  <th>Laboratory</th>
                  <th>Address</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((lab) => {
                  const selected = lab.id === selectedId;
                  return (
                    <tr key={lab.id} data-selected={selected ? 'true' : 'false'}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{lab.name || lab.id}</div>
                        <div className="ln-mono" style={{ color: 'var(--ln-muted)', marginTop: 2 }}>
                          {lab.id}
                        </div>
                      </td>
                      <td>{textOrMissing(lab.address)}</td>
                      <td>
                        <StatusBadge status={lab.verificationStatus || lab.status} />
                      </td>
                      <td>
                        <AdminButton
                          size="sm"
                          tone={selected ? 'selected' : 'default'}
                          disabled={busyKey === `${lab.id}:detail`}
                          onClick={() => void inspectLab(lab.id)}
                        >
                          {busyKey === `${lab.id}:detail` ? 'Loading...' : selected ? 'Selected' : 'Inspect'}
                        </AdminButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ln-split-sticky">
            {activeLab ? (
              <AdminPanel
                title={activeLab.name || activeLab.id}
                meta={`Updated ${formatWhen(activeLab.updatedAt)}`}
                actions={<StatusBadge status={activeStatus} />}
              >
                {detailErrors[activeLab.id] ? (
                  <AdminAlert tone="error" message={detailErrors[activeLab.id]} />
                ) : null}

                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ln-muted)', textTransform: 'uppercase' }}>
                    Laboratory ID
                  </div>
                  <CopyableId value={activeLab.id} />
                </div>

                <AdminFacts
                  items={[
                    { label: 'Address', value: textOrMissing(activeLab.address) },
                    {
                      label: 'Tests',
                      value: activeLab.tests?.length ? activeLab.tests.join(', ') : 'Not provided',
                    },
                    { label: 'Created', value: formatWhen(activeLab.createdAt) },
                    { label: 'Updated', value: formatWhen(activeLab.updatedAt) },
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
                                id: activeLab.id,
                                name: activeLab.name || activeLab.id,
                                action,
                              });
                            } else {
                              void applyAction(activeLab.id, action);
                            }
                          }}
                        >
                          {busyKey === `${activeLab.id}:${action}` ? 'Working...' : actionLabel[action]}
                        </AdminButton>
                      );
                    });
                  })()}
                </div>
              </AdminPanel>
            ) : (
              <AdminState
                title="Select a laboratory"
                detail="Choose a laboratory row on the left to inspect its full record and run review transitions."
              />
            )}
          </div>
        </div>
      ) : null}

      <AdminConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState ? `${actionLabel[confirmState.action]} laboratory?` : ''}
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

LaboratoriesPage.requiredRoles = ['admin'];

export default LaboratoriesPage;
