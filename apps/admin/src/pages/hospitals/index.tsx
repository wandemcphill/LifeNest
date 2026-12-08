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
  AdminFacts,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminToolbar,
  formatWhen,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';
import type { AdminHospitalReviewAction } from '../../types/admin-api';

const statusFilters = [
  { label: 'All', value: '' },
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
  const [hospitals, setHospitals] = useState<HospitalApprovalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [actionNotice, setActionNotice] = useState<string>();
  const [busyId, setBusyId] = useState<string>();
  const [detailById, setDetailById] = useState<Record<string, HospitalApprovalRecord>>({});
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});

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
    setBusyId(id);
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
      setActionNotice(`${actionLabel[action]} completed for ${updated.name || updated.id}.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Hospital review action failed.'));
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
      const detail = await authorizedRequest((token) => getHospitalApproval(token, id));
      setDetailById((current) => ({ ...current, [id]: detail }));
    } catch (error) {
      setDetailErrors((current) => ({
        ...current,
        [id]: messageFromUnknown(error, 'Hospital detail could not be loaded.'),
      }));
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <AdminPage
      eyebrow="Medical review"
      title="Hospitals"
      description="Hospital records and review actions come from the medical hospital APIs. Counts below are the rows returned by the latest request."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      <AdminToolbar>
        {statusFilters.map((filter) => (
          <AdminButton
            key={filter.value || 'all'}
            tone={statusFilter === filter.value ? 'selected' : 'default'}
            onClick={() => setStatusFilter(filter.value)}
          >
            {filter.label}
          </AdminButton>
        ))}
      </AdminToolbar>

      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {actionNotice ? <AdminAlert tone="success" message={actionNotice} /> : null}

      {loading && hospitals.length === 0 ? (
        <AdminState title="Loading hospitals" detail="Reading the medical hospital directory." />
      ) : null}

      {!loading && !loadError && hospitals.length === 0 ? (
        <AdminState title="No hospitals returned" detail="This status filter did not return any hospital records." />
      ) : null}

      {!loading && !loadError && hospitals.length > 0 ? (
        <p style={{ margin: '0 0 12px', color: '#647067', fontSize: 13, fontWeight: 700 }}>
          {returnedLabel(hospitals.length, hospitals.length === 1 ? 'hospital' : 'hospitals')}
        </p>
      ) : null}

      {hospitals.map((hospital) => {
        const actions = hospitalActionsForStatus(hospital.verificationStatus);
        const busy = busyId === hospital.id;
        const detail = detailById[hospital.id];

        return (
          <AdminPanel key={hospital.id} title={textOrMissing(hospital.name)}>
            <AdminFacts
              items={[
                { label: 'Id', value: textOrMissing(hospital.id) },
                { label: 'Status', value: textOrMissing(hospital.verificationStatus || hospital.status) },
                { label: 'Address', value: textOrMissing(hospital.address) },
                {
                  label: 'Services',
                  value: hospital.services?.length ? hospital.services.join(', ') : 'Not provided',
                },
                { label: 'Updated', value: formatWhen(hospital.updatedAt) },
              ]}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              <AdminButton disabled={Boolean(busyId)} onClick={() => void loadDetail(hospital.id)}>
                {busy ? 'Working...' : 'Load detail'}
              </AdminButton>
              {actions.length === 0 ? (
                <span style={{ color: '#647067', fontSize: 13 }}>
                  No review transition is available from {textOrMissing(hospital.verificationStatus)}.
                </span>
              ) : null}
              {actions.map((action) => (
                <AdminButton
                  key={action}
                  disabled={Boolean(busyId)}
                  onClick={() => void applyAction(hospital.id, action)}
                >
                  {busy ? 'Working...' : actionLabel[action]}
                </AdminButton>
              ))}
            </div>
            {detailErrors[hospital.id] ? (
              <AdminAlert tone="error" message={detailErrors[hospital.id]} />
            ) : null}
            {detail ? (
              <div style={{ marginTop: 12 }}>
                <AdminFacts
                  items={[
                    { label: 'Detail id', value: textOrMissing(detail.id) },
                    { label: 'Name', value: textOrMissing(detail.name) },
                    {
                      label: 'Status',
                      value: textOrMissing(detail.verificationStatus || detail.status),
                    },
                    { label: 'Address', value: textOrMissing(detail.address) },
                    {
                      label: 'Services',
                      value: detail.services?.length ? detail.services.join(', ') : 'none returned',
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

HospitalsPage.requiredRoles = ['admin'];

export default HospitalsPage;
