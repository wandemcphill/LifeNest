import { Controller, Get, Query } from '@nestjs/common';
import {
  DiscoveryCoreQuery,
  DiscoveryCoreService,
} from './discovery-core.service';
import { PilotFreezeCheck } from '../healthcare-marketplace-ops/healthcare-pilot-freeze.decorator';

@Controller('discovery')
export class DiscoveryCoreController {
  constructor(private readonly discoveryCore: DiscoveryCoreService) {}

  @Get('marketplace')
  @PilotFreezeCheck('disable_discovery')
  marketplace(@Query() query: DiscoveryCoreQuery) {
    return this.discoveryCore.discoverMarketplace(query);
  }
}
