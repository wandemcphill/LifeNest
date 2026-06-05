import { SetMetadata } from '@nestjs/common';

export const PROTECTED_ACTION_KEY = 'protected_action';

export interface ProtectedActionOptions {
  purpose: string;
  maxAgeMs?: number;
}

export const ProtectedAction = (options: ProtectedActionOptions) =>
  SetMetadata(PROTECTED_ACTION_KEY, options);
