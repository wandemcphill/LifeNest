import { Module } from '@nestjs/common';
import { FeedsModule } from '../feeds/feeds.module';
import { DistrictHomeService } from './district-home.service';
import { DistrictsController } from './districts.controller';

@Module({
  imports: [FeedsModule],
  controllers: [DistrictsController],
  providers: [DistrictHomeService],
  exports: [DistrictHomeService],
})
export class DistrictsModule {}
