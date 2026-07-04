import { Module } from '@nestjs/common';
import { LifeCreditsController } from './life-credits.controller';
import { LifeCreditsService } from './life-credits.service';

@Module({
  controllers: [LifeCreditsController],
  providers: [LifeCreditsService],
  exports: [LifeCreditsService],
})
export class LifeCreditsModule {}
