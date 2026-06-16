import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminEconomyService, type EconomySettingsPatch } from './admin-economy.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('admin/economy')
export class AdminEconomyController {
  constructor(private readonly economy: AdminEconomyService) {}

  @Get()
  getSettings() {
    return this.economy.getSettings();
  }

  @Post()
  updateSettings(@Body() body: EconomySettingsPatch) {
    return this.economy.updateSettings(body || {});
  }
}
