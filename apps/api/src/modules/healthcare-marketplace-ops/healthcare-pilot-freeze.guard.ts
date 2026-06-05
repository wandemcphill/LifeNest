import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  HEALTHCARE_PILOT_FREEZE_CONTROLS_KEY,
} from './healthcare-pilot-freeze.decorator';
import { HealthcarePilotOperationsService } from './healthcare-pilot-operations.service';
import type { HealthcarePilotFreezeControl } from './healthcare-pilot-operations.types';

@Injectable()
export class HealthcarePilotFreezeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly pilot: HealthcarePilotOperationsService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const controls =
      this.reflector.getAllAndOverride<ReadonlyArray<HealthcarePilotFreezeControl>>(
        HEALTHCARE_PILOT_FREEZE_CONTROLS_KEY,
        [context.getHandler(), context.getClass()],
      ) || [];

    for (const control of controls) {
      if (this.pilot.isFrozen(control)) {
        throw new ServiceUnavailableException(
          `Pilot operational freeze is active for ${control}.`,
        );
      }
    }

    return true;
  }
}
