import { SetMetadata } from '@nestjs/common';
import type { HealthcarePilotFreezeControl } from './healthcare-pilot-operations.types';

export const HEALTHCARE_PILOT_FREEZE_CONTROLS_KEY = 'healthcarePilotFreezeControls';

export const PilotFreezeCheck = (...controls: HealthcarePilotFreezeControl[]) =>
  SetMetadata(HEALTHCARE_PILOT_FREEZE_CONTROLS_KEY, controls);
