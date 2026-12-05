export type ProtectedTransactionFailureKind = 'sign-in' | 'unavailable';

export const protectedTransactionSignInMessage =
  'Sign in to view protected transactions.';

export const protectedTransactionUnavailableMessage =
  'Protected transactions are unavailable.';

export function protectedTransactionFailureKind(input: {
  status?: number;
  message?: string;
}): ProtectedTransactionFailureKind {
  if (input.status === 401 || input.status === 403) {
    return 'sign-in';
  }

  if (/\b(401|403|unauthorized|forbidden)\b/i.test(input.message ?? '')) {
    return 'sign-in';
  }

  return 'unavailable';
}

export function protectedTransactionFailureMessage(
  kind: ProtectedTransactionFailureKind,
) {
  return kind === 'sign-in'
    ? protectedTransactionSignInMessage
    : protectedTransactionUnavailableMessage;
}

export function protectedTransactionFailureDetail(
  kind: ProtectedTransactionFailureKind,
) {
  return kind === 'sign-in'
    ? 'Live reads require an admin sign-in. No substitute rows are shown.'
    : 'Live reads failed. No substitute rows are shown.';
}
