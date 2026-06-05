import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CreatorEconomyService } from './creator-economy.service';

@Controller('creator-economy')
export class CreatorEconomyController {
  constructor(private readonly creatorEconomy: CreatorEconomyService) {}

  @Post('events')
  recordEvent(@Body() body: any) {
    return this.creatorEconomy.recordEvent(body);
  }

  @Post('tips')
  recordTip(@Body() body: any) {
    return this.creatorEconomy.recordTip(body);
  }

  @Post('room-rentals')
  recordRoomRental(@Body() body: any) {
    return this.creatorEconomy.recordRoomRental(body);
  }

  @Get('metrics')
  metrics(@Query('creatorId') creatorId?: string) {
    return this.creatorEconomy.creatorMetrics(creatorId);
  }

  @Get('creators/:creatorId/can-host')
  canHost(@Param('creatorId') creatorId: string) {
    return this.creatorEconomy.canHostCreatorRoom(creatorId);
  }
}
