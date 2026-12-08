import { adminApiForToken } from '../../lib/admin-api';
import type { AdminVerificationSubjectTrustDto } from '../../types/admin-api';
import {
  verificationRequestsFromPayload,
  type VerificationRequestRecord,
} from './verification-requests';

export type { VerificationRequestRecord };
export type SubjectTrustRecord = AdminVerificationSubjectTrustDto;

export async function fetchVerificationRequests(accessToken?: string) {
  if (!accessToken) {
    throw new Error('An access token is required to load verification requests.');
  }

  const records = await adminApiForToken(accessToken).verification.list();
  return verificationRequestsFromPayload(records);
}

export async function fetchExpiringVerifications(accessToken?: string) {
  if (!accessToken) {
    throw new Error('An access token is required to load expiring verifications.');
  }

  const records = await adminApiForToken(accessToken).verification.expiring();
  return verificationRequestsFromPayload(records);
}

export async function fetchSubjectTrust(
  accessToken: string | undefined,
  subjectType: string,
  subjectId: string,
) {
  if (!accessToken) {
    throw new Error('An access token is required to load subject trust.');
  }
  if (!subjectType.trim() || !subjectId.trim()) {
    throw new Error('Subject type and subject id are required to load trust.');
  }

  return adminApiForToken(accessToken).verification.subjectTrust(
    subjectType.trim(),
    subjectId.trim(),
  );
}
