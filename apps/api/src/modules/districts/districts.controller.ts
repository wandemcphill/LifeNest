import { Controller, Get, Param } from '@nestjs/common';
import { DistrictHomeService } from './district-home.service';

@Controller('districts')
export class DistrictsController {
  constructor(private readonly homes: DistrictHomeService) {}

  @Get(':id/home')
  home(@Param('id') id: string) {
    return this.homes.home(id);
  }
}
