import { adminApiForToken, requireAdminApiList } from '../../lib/admin-api';
import type {
  AdminCredentialDocumentStatusInputDto,
  AdminVerificationRecordDto,
  AdminVerificationSubjectTrustDto,
  AdminVerificationSubmissionDto,
  VerificationStatus,
} from '../../types/admin-api';
import {
  verificationRequestsFromPayload,
  type VerificationRequestRecord,
} from './verification-requests';

export type { VerificationRequestRecord };
export type SubjectTrustRecord = AdminVerificationSubjectTrustDto;
export type VerificationDetailRecord = AdminVerificationRecordDto;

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

export async function fetchAllowedTransitions(
  accessToken: string | undefined,
  status: string,
) {
  if (!accessToken) {
    throw new Error('An access token is required to load allowed transitions.');
  }
  if (!status.trim()) {
    throw new Error('A verification status is required to load allowed transitions.');
  }

  const next = await adminApiForToken(accessToken).verification.allowedTransitions(
    status.trim() as VerificationStatus,
  );
  return requireAdminApiList<VerificationStatus>(next, 'Verification transitions');
}

export async function fetchVerification(accessToken: string | undefined, id: string) {
  if (!accessToken) {
    throw new Error('An access token is required to load verification detail.');
  }
  if (!id.trim()) {
    throw new Error('A verification id is required to load detail.');
  }

  const record = await adminApiForToken(accessToken).verification.get(id.trim());
  if (!record?.id) {
    throw new Error('Verification detail response did not include a verification id.');
  }
  return record;
}

export async function submitVerification(
  accessToken: string | undefined,
  input: AdminVerificationSubmissionDto,
) {
  if (!accessToken) {
    throw new Error('An access token is required to submit a verification.');
  }
  const subjectId = input.subjectId?.trim();
  const subjectType = input.subjectType?.trim();
  if (!subjectType) {
    throw new Error('Subject type is required to submit a verification.');
  }
  if (!subjectId) {
    throw new Error('Subject id is required to submit a verification.');
  }

  const record = await adminApiForToken(accessToken).verification.submit({
    ...input,
    subjectId,
    subjectType: subjectType as AdminVerificationSubmissionDto['subjectType'],
  });
  if (!record?.id) {
    throw new Error('Verification submit response did not include a verification id.');
  }
  return record;
}

export async function fetchMyVerifications(accessToken?: string) {
  if (!accessToken) {
    throw new Error('An access token is required to load verifications filed by you.');
  }

  const records = await adminApiForToken(accessToken).verification.mine();
  return verificationRequestsFromPayload(records);
}

export async function updateCredentialDocumentStatus(
  accessToken: string | undefined,
  documentId: string,
  input: AdminCredentialDocumentStatusInputDto,
) {
  if (!accessToken) {
    throw new Error('An access token is required to update credential document status.');
  }
  if (!documentId.trim()) {
    throw new Error('A credential document id is required.');
  }

  return adminApiForToken(accessToken).verification.updateCredentialDocumentStatus(
    documentId.trim(),
    input,
  );
}
