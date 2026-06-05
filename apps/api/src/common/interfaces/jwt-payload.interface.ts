import type { AuthRole } from '../auth/roles';

export interface JwtPayload {
  sub: string;
  email: string;
  role: AuthRole | string;
  verified?: boolean;
  sid?: string;
  did?: string;
  iat?: number;
  exp?: number;
}
