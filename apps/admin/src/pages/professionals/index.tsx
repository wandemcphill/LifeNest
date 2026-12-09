import { useCallback, useEffect, useState } from 'react';
import {
  requireAdminApiList,
  type ProfessionalApprovalRecord,
} from '../../lib/admin-api';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import { callAdminApi } from '../../modules/auth/admin-api-session';
import {
  AdminAlert,
  AdminButton,
  AdminConfirmDialog,
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminToolbar,
  ClinicalReviewNav,
  CopyableId,
  StatusBadge,
  formatAmount,
  formatWhen,
  humanizeStatus,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';

const STATUS_FILTERS = ['', 'submitted', 'in_review', 'approved', 'rejected', 'suspended'] as const;
type ReviewAction = 'review' | 'approve' | 'reject' | 'suspend' | 'resubmit';

const ProfessionalsPage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<ProfessionalApprovalRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [detail, setDetail] = useState<ProfessionalApprovalRecord>();
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busyKey, setBusyKey] = useState<string>();
  const [confirmState, setConfirmState] = useState<{
    id: string;
    name: string;
    action: ReviewAction;
  }>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const next = await authorizedRequest((token) =>
        callAdminApi(token, async (api) => {
          const rows = await api.professionals.list(status ? { status } : {});
          return requireAdminApiList<ProfessionalApprovalRecord>(rows, 'Professional list');
        }),
      );
      setItems(next);
    } catch (caught) {
      setItems([]);
      setError(messageFromUnknown(caught, 'Healthcare professionals could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function inspectProfessional(id: string) {
    setSelectedId(id);
    setLoadingDetail(true);
    setError(undefined);
    try {
      const record = await authorizedRequest((token) =>
        callAdminApi(token, (api) => api.professionals.get(id)),
      );
      setDetail(record);
    } catch (caught) {
      setError(messageFromUnknown(caught, 'Professional detail could not be loaded.'));
    } finally {
      setLoadingDetail(false);
    }
  }

  async function runAction(id: string, action: ReviewAction) {
    const key = `${id}:${action}`;
    setBusyKey(key);
    setError(undefined);
    setNotice(undefined);
    const trimmedNote = note.trim() || undefined;
    try {
      const updated = await authorizedRequest((token) =>
        callAdminApi(token, (api) => {
          switch (action) {
            case 'review':
              return api.professionals.beginReview(id, trimmedNote);
            case 'approve':
              return api.professionals.approve(id, trimmedNote);
            case 'reject':
              return api.professionals.reject(id, trimmedNote);
            case 'suspend':
              return api.professionals.suspend(id, trimmedNote);
            case 'resubmit':
              return api.professionals.resubmit(id, trimmedNote);
          }
        }),
      );
      setNotice(`Updated professional ${updated.displayName || id} to ${humanizeStatus(updated.verificationStatus)}.`);
      if (selectedId === id) {
        setDetail(updated);
      }
      setNote('');
      await load();
    } catch (caught) {
      setError(messageFromUnknown(caught, 'Professional review action failed.'));
    } finally {
      setBusyKey(undefined);
      setConfirmState(undefined);
    }
  }

  const query = search.trim().toLowerCase();
  const filtered = query
    ? items.filter((item) =>
        [item.id, item.displayName, item.role, item.district, ...(item.specialties || [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(query),
      )
    : items;

  const activeRecord = detail && detail.id === selectedId ? detail : items.find((i) => i.id === selectedId);

  return (
    <AdminPage
      title="Healthcare Professionals"
      description="Inspect clinician credentials, review status, specialties, and approve or suspend marketplace visibility."
      subnav={<ClinicalReviewNav active="professionals" />}
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {error ? <AdminAlert tone="error" message={error} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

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
            {STATUS_FILTERS.map((item) => (
              <AdminButton
                key={item || 'all'}
                size="sm"
                tone={status === item ? 'selected' : 'default'}
                onClick={() => setStatus(item)}
              >
                {item ? humanizeStatus(item) : 'All statuses'}
              </AdminButton>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              className="ln-input"
              style={{ width: 240, minHeight: 34 }}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filter by name, role, specialty..."
              aria-label="Filter healthcare professionals"
            />
            <span style={{ color: 'var(--ln-muted)', fontSize: 12, fontWeight: 700 }}>
              {returnedLabel(filtered.length, 'professionals')}
            </span>
          </div>
        </div>
      </AdminPanel>

      {loading && items.length === 0 ? (
        <AdminState title="Loading professionals" detail="Fetching clinical provider profiles from the medical API." />
      ) : null}

      {!loading && !error && filtered.length === 0 ? (
        <AdminState
          title="No professionals match this filter"
          detail="Try switching the status filter or clearing your search query."
        />
      ) : null}

      {filtered.length > 0 ? (
        <div className="ln-split">
          <div className="ln-table-wrap">
            <table className="ln-table">
              <thead>
                <tr>
                  <th>Clinician</th>
                  <th>Role &amp; District</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const selected = item.id === selectedId;
                  return (
                    <tr key={item.id} data-selected={selected ? 'true' : 'false'}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{item.displayName || item.id}</div>
                        <div className="ln-mono" style={{ color: 'var(--ln-muted)', marginTop: 2 }}>
                          {item.id}
                        </div>
                        {item.specialties && item.specialties.length > 0 ? (
                          <div style={{ color: 'var(--ln-ink-secondary)', fontSize: 12, marginTop: 4 }}>
                            {item.specialties.join(', ')}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <div>{humanizeStatus(item.role)}</div>
                        <div style={{ color: 'var(--ln-muted)', fontSize: 12 }}>{textOrMissing(item.district)}</div>
                      </td>
                      <td>
                        <StatusBadge status={item.verificationStatus} />
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          <AdminButton
                            size="sm"
                            tone={selected ? 'selected' : 'default'}
                            onClick={() => void inspectProfessional(item.id)}
                          >
                            {selected ? 'Selected' : 'Inspect'}
                          </AdminButton>
                          <AdminButton
                            size="sm"
                            variant="primary"
                            disabled={Boolean(busyKey)}
                            onClick={() => void runAction(item.id, 'approve')}
                          >
                            {busyKey === `${item.id}:approve` ? 'Approving...' : 'Approve'}
                          </AdminButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ln-split-sticky">
            {activeRecord ? (
              <AdminPanel
                title={activeRecord.displayName || activeRecord.id}
                meta={loadingDetail ? 'Loading full credential record...' : `Role: ${humanizeStatus(activeRecord.role)}`}
                actions={<StatusBadge status={activeRecord.verificationStatus} />}
              >
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ln-muted)', textTransform: 'uppercase' }}>
                    Professional ID
                  </div>
                  <CopyableId value={activeRecord.id} />
                </div>

                <AdminFacts
                  items={[
                    { label: 'User ID', value: textOrMissing(activeRecord.userId), mono: true },
                    { label: 'District', value: textOrMissing(activeRecord.district) },
                    { label: 'License number', value: textOrMissing(activeRecord.licenseNumber), mono: true },
                    {
                      label: 'Consultation fee',
                      value: formatAmount(activeRecord.consultationFee, activeRecord.currency),
                      mono: true,
                    },
                    {
                      label: 'Specialties',
                      value:
                        activeRecord.specialties && activeRecord.specialties.length > 0
                          ? activeRecord.specialties.join(', ')
                          : 'Not provided',
                    },
                    {
                      label: 'Languages',
                      value:
                        activeRecord.languages && activeRecord.languages.length > 0
                          ? activeRecord.languages.join(', ')
                          : 'Not provided',
                    },
                    { label: 'Updated', value: formatWhen(activeRecord.updatedAt) },
                  ]}
                />

                <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--ln-border)' }}>
                  <AdminField label="Reviewer note (optional)">
                    <input
                      className="ln-input"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="Reason or verification reference"
                    />
                  </AdminField>

                  <div className="ln-toolbar" style={{ marginTop: 12, marginBottom: 0 }}>
                    <AdminButton
                      size="sm"
                      disabled={Boolean(busyKey)}
                      onClick={() => void runAction(activeRecord.id, 'review')}
                    >
                      {busyKey === `${activeRecord.id}:review` ? 'Starting...' : 'Start review'}
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="primary"
                      disabled={Boolean(busyKey)}
                      onClick={() => void runAction(activeRecord.id, 'approve')}
                    >
                      {busyKey === `${activeRecord.id}:approve` ? 'Approving...' : 'Approve'}
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="danger"
                      disabled={Boolean(busyKey)}
                      onClick={() =>
                        setConfirmState({
                          id: activeRecord.id,
                          name: activeRecord.displayName || activeRecord.id,
                          action: 'reject',
                        })
                      }
                    >
                      Reject
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="danger"
                      disabled={Boolean(busyKey)}
                      onClick={() =>
                        setConfirmState({
                          id: activeRecord.id,
                          name: activeRecord.displayName || activeRecord.id,
                          action: 'suspend',
                        })
                      }
                    >
                      Suspend
                    </AdminButton>
                    {activeRecord.verificationStatus === 'rejected' ? (
                      <AdminButton
                        size="sm"
                        disabled={Boolean(busyKey)}
                        onClick={() => void runAction(activeRecord.id, 'resubmit')}
                      >
                        Resubmit
                      </AdminButton>
                    ) : null}
                  </div>
                </div>
              </AdminPanel>
            ) : (
              <AdminState
                title="Select a clinician to inspect"
                detail="Choose any row on the left to view licensing details and apply review transitions."
              />
            )}
          </div>
        </div>
      ) : null}

      <AdminConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState ? `${humanizeStatus(confirmState.action)} professional?` : ''}
        detail={
          confirmState
            ? `This will mark ${confirmState.name} as ${confirmState.action === 'reject' ? 'rejected' : 'suspended'} and remove them from public provider discovery.`
            : ''
        }
        confirmLabel={confirmState ? humanizeStatus(confirmState.action) : 'Confirm'}
        destructive
        busy={Boolean(busyKey)}
        onCancel={() => setConfirmState(undefined)}
        onConfirm={() => {
          if (confirmState) {
            void runAction(confirmState.id, confirmState.action);
          }
        }}
      />
    </AdminPage>
  );
};

ProfessionalsPage.requiredRoles = ['admin'];

export default ProfessionalsPage;
