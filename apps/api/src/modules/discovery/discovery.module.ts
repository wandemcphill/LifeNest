import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { MedicalModule } from '../medical/medical.module';
import { ProtectedTransactionsModule } from '../protected-transactions/protected-transactions.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { StorefrontsModule } from '../storefronts/storefronts.module';
import { DiscoveryCoreController } from './discovery-core.controller';
import { DiscoveryCoreService } from './discovery-core.service';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';

@Module({
  imports: [
    AnalyticsModule,
    MedicalModule,
    ProtectedTransactionsModule,
    RecommendationsModule,
    StorefrontsModule,
  ],
  controllers: [DiscoveryController, DiscoveryCoreController],
  providers: [DiscoveryService, DiscoveryCoreService],
  exports: [DiscoveryService, DiscoveryCoreService],
})
export class DiscoveryModule {}
