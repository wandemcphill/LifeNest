import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConsentGuard } from './common/guards/consent.guard';
import { GlobalAuthGuard } from './common/guards/global-auth.guard';
import { ProtectedActionGuard } from './common/guards/protected-action.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { PrismaModule } from './common/prisma/prisma.module';
import { LiveKitModule } from './modules/livekit/livekit.module';
import { AiModule } from './modules/ai/ai.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { AwarenessModule } from './modules/awareness/awareness.module';
import { CommunityModule } from './modules/community/community.module';
import { ConsultationsModule } from './modules/consultations/consultations.module';
import { CoinsModule } from './modules/coins/coins.module';
import { CreatorContentModule } from './modules/creator-content/creator-content.module';
import { CreatorEconomyModule } from './modules/creator-economy/creator-economy.module';
import { DiscoveryModule } from './modules/discovery/discovery.module';
import { FeedsModule } from './modules/feeds/feeds.module';
import { HealthModule } from './modules/health/health.module';
import { HealthVaultModule } from './modules/health-vault/health-vault.module';
import {
  HealthcareMarketplaceOpsModule,
  HealthcarePilotFreezeGuard,
} from './modules/healthcare-marketplace-ops';
import { MedicalModule } from './modules/medical/medical.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { NestPulseModule } from './modules/nestpulse/nestpulse.module';
import { NestReelModule } from './modules/nestreel/nestreel.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { LivestreamBoostsModule } from './modules/livestream-boosts/livestream-boosts.module';
import { AdminEconomyModule } from './modules/admin-economy/admin-economy.module';
import { TreasuryModule } from './modules/treasury/treasury.module';
import { CreatorSubscribersModule } from './modules/creator-subscribers/creator-subscribers.module';
import { PostingFeesModule } from './modules/posting-fees/posting-fees.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { EligibilityModule } from './modules/eligibility/eligibility.module';
import { LifeCreditsModule } from './modules/life-credits/life-credits.module';
import { DonorModule } from './modules/donor/donor.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { OrgCommerceModule } from './modules/org-commerce/org-commerce.module';
import { AssistantModule } from './modules/assistant/assistant.module';
import { FeatureFlagsModule } from './modules/feature-flags/feature-flags.module';
import { CommissionPolicyModule } from './modules/commission-policy/commission-policy.module';
import { ContentLicenseModule } from './modules/content-license/content-license.module';
import { ObservabilityModule } from './modules/observability';
import { OperationalOutboxModule } from './modules/operational-outbox';
import { PaymentsModule } from './modules/payments/payments.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { ProtectedTransactionsModule } from './modules/protected-transactions/protected-transactions.module';
import { RecommendationsModule } from './modules/recommendations/recommendations.module';
import { RedisModule } from './modules/redis/redis.module';
import { RealtimeModule } from './modules/realtime';
import { ReplaysModule } from './modules/replays/replays.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { SearchModule } from './modules/search/search.module';
import { SecurityModule } from './modules/security/security.module';
import { StorageModule } from './modules/storage/storage.module';
import { StorefrontsModule } from './modules/storefronts/storefronts.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { SupportGroupsModule } from './modules/support-groups/support-groups.module';
import { TippingModule } from './modules/tipping/tipping.module';
import { CreatorEarningsMaintenanceModule } from './modules/tipping/creator-earnings-maintenance.module';
import { UsersModule } from './modules/users/users.module';
import { VerificationModule } from './modules/verification/verification.module';
import { VisitSafetyModule } from './modules/visit-safety/visit-safety.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { FirebaseModule } from './modules/firebase/firebase.module';
import { EmailModule } from './modules/email/email.module';
import { SmsModule } from './modules/sms/sms.module';
import { HospitalsModule } from './modules/hospitals/hospitals.module';
import { SupportEscalationsModule } from './modules/support-escalations/support-escalations.module';

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    FirebaseModule,
    EmailModule,
    SmsModule,
    RealtimeModule,
    PrivacyModule,
    OperationalOutboxModule,
    AuditModule,
    SecurityModule,
    AwarenessModule,
    AuthModule,
    HealthModule,
    UsersModule,
    CommunityModule,
    DiscoveryModule,
    FeedsModule,
    HealthVaultModule,
    RoomsModule,
    SupportGroupsModule,
    LiveKitModule,
    AiModule,
    ReplaysModule,
    WalletModule,
    PaymentsModule,
    CoinsModule,
    ProtectedTransactionsModule,
    VisitSafetyModule,
    ConsultationsModule,
    HealthcareMarketplaceOpsModule,
    CreatorEconomyModule,
    CreatorContentModule,
    MedicalModule,
    VerificationModule,
    NotificationsModule,
    NestPulseModule,
    NestReelModule,
    LivestreamBoostsModule,
    AdminEconomyModule,
    TreasuryModule,
    CreatorSubscribersModule,
    PostingFeesModule,
    OrganizationsModule,
    EligibilityModule,
    LifeCreditsModule,
    DonorModule,
    InventoryModule,
    OrgCommerceModule,
    AssistantModule,
    FeatureFlagsModule,
    CommissionPolicyModule,
    ContentLicenseModule,
    StorageModule,
    StorefrontsModule,
    SubscriptionsModule,
    SearchModule,
    RecommendationsModule,
    TippingModule,
    CreatorEarningsMaintenanceModule,
    ModerationModule,
    AnalyticsModule,
    ObservabilityModule,
    HospitalsModule,
    SupportEscalationsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: GlobalAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ProtectedActionGuard,
    },
    {
      provide: APP_GUARD,
      useClass: HealthcarePilotFreezeGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ConsentGuard,
    },
  ],
})
export class AppModule {}
