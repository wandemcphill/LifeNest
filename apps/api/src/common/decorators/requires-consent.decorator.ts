import { SetMetadata } from '@nestjs/common';

export const REQUIRED_CONSENT_SCOPES_KEY = 'requiredConsentScopes';
export const RequiresConsent = (...scopes: string[]) =>
  SetMetadata(REQUIRED_CONSENT_SCOPES_KEY, scopes);
