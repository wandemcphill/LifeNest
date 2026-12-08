import { requireAdminApiList } from '../../lib/admin-api';
import type { AdminHospitalReviewAction, HospitalDirectoryDto } from '../../types/admin-api';
import { callAdminApi } from '../auth/admin-api-session';

export type HospitalApprovalRecord = HospitalDirectoryDto;

const hospitalActionsByStatus: Record<string, readonly AdminHospitalReviewAction[]> = {
  submitted: ['review', 'reject', 'suspend'],
  in_review: ['approve', 'reject', 'suspend'],
  approved: ['suspend'],
  rejected: [],
  suspended: ['review', 'reject'],
};

export function hospitalActionsForStatus(status: string | undefined) {
  if (!status) {
    return [];
  }

  return hospitalActionsByStatus[status] ?? [];
}

export function listHospitalApprovals(token: string, status?: string) {
  return callAdminApi(token, async (api) => {
    const hospitals = await api.hospitals.list(status ? { status } : {});
    return requireAdminApiList<HospitalDirectoryDto>(hospitals, 'Hospital list');
  });
}

export function getHospitalApproval(token: string, id: string) {
  return callAdminApi(token, async (api) => {
    const hospital = await api.hospitals.get(id);
    if (!hospital?.id) {
      throw new Error('Hospital detail response did not include a hospital id.');
    }
    return hospital;
  });
}

export function reviewHospitalApproval(
  token: string,
  id: string,
  action: AdminHospitalReviewAction,
) {
  return callAdminApi(token, (api) => {
    switch (action) {
      case 'review':
        return api.hospitals.beginReview(id);
      case 'approve':
        return api.hospitals.approve(id);
      case 'reject':
        return api.hospitals.reject(id);
      case 'suspend':
        return api.hospitals.suspend(id);
      default:
        throw new Error(`Unsupported hospital review action: ${action}`);
    }
  });
}
