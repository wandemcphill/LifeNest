import { Module } from '@nestjs/common';
import { CreatorEconomyController } from './creator-economy.controller';
import { CreatorEconomyService } from './creator-economy.service';

@Module({
  controllers: [CreatorEconomyController],
  providers: [CreatorEconomyService],
  exports: [CreatorEconomyService],
})
export class CreatorEconomyModule {}
