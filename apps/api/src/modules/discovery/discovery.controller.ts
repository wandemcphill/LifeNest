import { Controller, Get, Query } from '@nestjs/common';
import { PilotFreezeCheck } from '../healthcare-marketplace-ops/healthcare-pilot-freeze.decorator';
import { DiscoveryService } from './discovery.service';

@Controller('discovery')
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get()
  @PilotFreezeCheck('disable_discovery')
  home(@Query('district') district?: string) {
    return this.discovery.getDiscoveryHome(district);
  }
}
