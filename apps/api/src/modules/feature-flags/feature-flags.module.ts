import { Global, Module } from '@nestjs/common';
import { FeatureFlagsController } from './feature-flags.controller';
import { FeatureFlagsGuard } from './feature-flags.guard';
import { FeatureFlagsService } from './feature-flags.service';

// Global so any controller can @UseGuards(FeatureFlagsGuard) + @RequireFeature.
@Global()
@Module({
  controllers: [FeatureFlagsController],
  providers: [
    { provide: FeatureFlagsService, useFactory: () => new FeatureFlagsService() },
    FeatureFlagsGuard,
  ],
  exports: [FeatureFlagsService, FeatureFlagsGuard],
})
export class FeatureFlagsModule {}
