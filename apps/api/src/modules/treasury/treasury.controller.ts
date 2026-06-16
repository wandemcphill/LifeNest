import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { TreasuryService } from './treasury.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('admin/treasury')
export class TreasuryController {
  constructor(private readonly treasury: TreasuryService) {}

  @Get()
  getTreasury(@Query('currency') currency?: string) {
    return this.treasury.getSnapshot(currency || 'NGN');
  }
}
