export type VerificationRequestRecord = {
  id: string;
  status: string;
  subjectType: string;
  subjectId: string;
};

export function verificationRequestsFromPayload(payload: unknown): VerificationRequestRecord[] {
  const records = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.requests)
      ? payload.requests
      : isRecord(payload) && Array.isArray(payload.items)
        ? payload.items
        : [];

  const normalized: VerificationRequestRecord[] = [];
  for (const record of records) {
    const value = isRecord(record) ? record : {};
    const id = stringField(value.id);
    if (!id) {
      continue;
    }

    normalized.push({
      id,
      status: stringField(value.status) || 'unknown',
      subjectType: stringField(value.subjectType) || 'subject',
      subjectId: stringField(value.subjectId),
    });
  }

  return normalized;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function stringField(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}
