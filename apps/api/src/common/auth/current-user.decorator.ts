import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthRole } from './roles';

export interface RequestUser {
  id: string;
  email: string;
  role: AuthRole;
  verified: boolean;
  sessionId?: string;
  deviceId?: string;
  isMinor?: boolean;
  guardianId?: string;
  guardianAccessStatus?: string;
  dependentIds?: string[];
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestUser | undefined =>
    context.switchToHttp().getRequest().user,
);
