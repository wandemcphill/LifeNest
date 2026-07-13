import 'package:flutter/widgets.dart';

import '../../features/admin/data/admin_economy_repository.dart';
import '../../features/profile/data/user_profile_repository.dart';
import '../../features/awareness/data/awareness_repository.dart';
import '../../features/auth/auth.dart';
import '../services/fcm_notification_service.dart';
import '../services/feature_flags_repository.dart';
import '../services/notification_router.dart';
import '../../features/consultations/consultations.dart';
import '../../features/discovery/data/marketplace_discovery_repository.dart';
import '../../features/health_ai/health_ai.dart';
import '../../features/health_vault/health_vault.dart';
import '../../features/live/data/live_room_repository.dart';
import '../../features/live/data/replay_repository.dart';
import '../../features/live/data/support_group_repository.dart';
import '../../features/creator_studio/data/creator_content_repository.dart';
import '../../features/hospitals/data/hospital_facility_repository.dart';
import '../../features/moderation/data/moderation_repository.dart';
import '../../features/medical/medical.dart';
import '../../features/notifications/data/notifications_repository.dart';
import '../../features/feed/data/feed_repository.dart';
import '../../features/feed/data/nestreel_repository.dart';
import '../../features/assistant/data/assistant_repository.dart';
import '../../features/content_license/data/content_license_repository.dart';
import '../../features/life_network/data/life_network_repository.dart';
import '../../features/payments/data/payment_repository.dart';
import '../../features/protected_transactions/protected_transactions.dart';
import '../../features/search/data/search_repository.dart';
import '../../features/storefronts/data/storefront_repository.dart';
import '../../features/subscriptions/data/subscription_repository.dart';
import '../../features/wallet/data/wallet_repository.dart';
import '../network/api_client.dart';
import '../network/lifenest_websocket_client.dart';

const _lifenestEnvironment = String.fromEnvironment(
  'LIFENEST_ENV',
  defaultValue: 'development',
);
const _lifenestApiBaseUrl = String.fromEnvironment('LIFENEST_API_BASE_URL');
const _lifenestRealtimeUrl = String.fromEnvironment('LIFENEST_REALTIME_URL');
const _dartVmProduct = bool.fromEnvironment('dart.vm.product');

/// Deployed backend used when no explicit `--dart-define` URL is provided for a
/// release/staging build. Prevents the app from hard-crashing on launch when it
/// is packaged without build-time overrides.
const _lifenestDefaultRemoteUrl = 'https://lifenest-api.onrender.com';

class LifeNestServiceConfig {
  final Uri restBaseUri;
  final Uri realtimeUri;
  final String realtimePath;
  final Map<String, String> defaultHeaders;

  const LifeNestServiceConfig({
    required this.restBaseUri,
    required this.realtimeUri,
    this.realtimePath = LifeNestWebSocketClient.socketIoPath,
    this.defaultHeaders = const {},
  });

  factory LifeNestServiceConfig.fromEnvironment() {
    final restBase = _lifenestApiBaseUrl.trim();
    final realtime = _lifenestRealtimeUrl.trim();
    final requiresExplicitConfig = _requiresExplicitRemoteConfig;

    if (restBase.isEmpty || realtime.isEmpty) {
      if (requiresExplicitConfig) {
        // Release/staging builds packaged without explicit `--dart-define`
        // overrides fall back to the deployed backend instead of throwing,
        // which would crash the app before the first frame renders.
        final defaultUri = _parseRemoteUri(
          'LIFENEST_API_BASE_URL',
          _lifenestDefaultRemoteUrl,
        );
        return LifeNestServiceConfig(
          restBaseUri: _withApiPath(defaultUri),
          realtimeUri: defaultUri,
        );
      }

      return LifeNestServiceConfig.local();
    }

    final restBaseUri = _parseRemoteUri('LIFENEST_API_BASE_URL', restBase);
    final realtimeUri = _parseRemoteUri('LIFENEST_REALTIME_URL', realtime);

    if (requiresExplicitConfig) {
      _assertNotLocalUri('LIFENEST_API_BASE_URL', restBaseUri);
      _assertNotLocalUri('LIFENEST_REALTIME_URL', realtimeUri);
    }

    return LifeNestServiceConfig(
      restBaseUri: _withApiPath(restBaseUri),
      realtimeUri: realtimeUri,
    );
  }

  factory LifeNestServiceConfig.local({
    String host = 'localhost',
    int restPort = 3000,
    int realtimePort = 3000,
  }) {
    if (_requiresExplicitRemoteConfig) {
      throw StateError(
        'LifeNestServiceConfig.local() is development-only and cannot be used '
        'for LifeNest $_lifenestEnvironment runtime.',
      );
    }

    return LifeNestServiceConfig(
      restBaseUri: Uri.parse('http://$host:$restPort/api'),
      realtimeUri: Uri.parse('http://$host:$realtimePort'),
      realtimePath: LifeNestWebSocketClient.socketIoPath,
    );
  }
}

class LifeNestProvider<T> {
  final T Function() _create;
  T? _value;

  LifeNestProvider(this._create);

  T read() {
    final currentValue = _value;
    if (currentValue != null) {
      return currentValue;
    }

    final createdValue = _create();
    _value = createdValue;
    return createdValue;
  }

  void overrideWith(T value) {
    _value = value;
  }

  void reset() {
    _value = null;
  }
}

class LifeNestProviders {
  final LifeNestServiceConfig config;

  /// The signed-in user's id, kept in sync by the startup gate on
  /// restore/login/sign-out. Route building is synchronous and can't await
  /// the auth session store, so this is the single mutable source of truth
  /// screens reached via named routes (no explicit dependencies) resolve
  /// their "current user" against.
  String? currentUserId;

  late final LifeNestProvider<LifeNestAuthSessionStore> authSessionStore =
      LifeNestProvider<LifeNestAuthSessionStore>(
        MemoryLifeNestAuthSessionStore.new,
      );

  late final LifeNestProvider<ApiClient> apiClient =
      LifeNestProvider<ApiClient>(
        () => ApiClient(
          baseUri: config.restBaseUri,
          defaultHeaders: config.defaultHeaders,
          accessTokenProvider: () async {
            final session = await authSessionStore.read().read();
            return session?.accessToken;
          },
          sessionRefreshHandler: _refreshSession,
        ),
      );

  late final LifeNestProvider<LifeNestAuthRepository> authRepository =
      LifeNestProvider<LifeNestAuthRepository>(
        () => LifeNestAuthRepository(apiClient.read()),
      );

  late final LifeNestProvider<LifeNestAuthSessionController>
  authSessionController = LifeNestProvider<LifeNestAuthSessionController>(
    () => LifeNestAuthSessionController(
      repository: authRepository.read(),
      sessionStore: authSessionStore.read(),
      fcmService: fcmNotificationService.read(),
    ),
  );

  late final LifeNestProvider<LifeNestWebSocketClient> websocketClient =
      LifeNestProvider<LifeNestWebSocketClient>(
        () => LifeNestWebSocketClient(
          uri: config.realtimeUri,
          socketPath: config.realtimePath,
          accessTokenProvider: () async {
            final session = await authSessionStore.read().read();
            return session?.accessToken;
          },
        ),
      );

  late final LifeNestProvider<WalletRepository> walletRepository =
      LifeNestProvider<WalletRepository>(
        () => WalletRepository(apiClient.read()),
      );

  late final LifeNestProvider<SearchRepository> searchRepository =
      LifeNestProvider<SearchRepository>(
        () => SearchRepository(apiClient.read()),
      );

  late final LifeNestProvider<MarketplaceDiscoveryRepository>
  marketplaceDiscoveryRepository =
      LifeNestProvider<MarketplaceDiscoveryRepository>(
        () => MarketplaceDiscoveryRepository(apiClient.read()),
      );

  late final LifeNestProvider<UserProfileRepository> userProfileRepository =
      LifeNestProvider<UserProfileRepository>(
        () => UserProfileRepository(apiClient.read()),
      );

  late final LifeNestProvider<LiveRoomRepository> liveRoomRepository =
      LifeNestProvider<LiveRoomRepository>(
        () => LiveRoomRepository(apiClient.read()),
      );

  late final LifeNestProvider<SupportGroupRepository> supportGroupRepository =
      LifeNestProvider<SupportGroupRepository>(
        () => SupportGroupRepository(apiClient.read()),
      );

  late final LifeNestProvider<ReplayRepository> replayRepository =
      LifeNestProvider<ReplayRepository>(
        () => ReplayRepository(apiClient.read()),
      );

  late final LifeNestProvider<ModerationRepository> moderationRepository =
      LifeNestProvider<ModerationRepository>(
        () => ModerationRepository(apiClient.read()),
      );

  late final LifeNestProvider<AdminEconomyRepository> adminEconomyRepository =
      LifeNestProvider<AdminEconomyRepository>(
        () => AdminEconomyRepository(apiClient.read()),
      );

  late final LifeNestProvider<CreatorContentRepository>
  creatorContentRepository = LifeNestProvider<CreatorContentRepository>(
    () => CreatorContentRepository(apiClient.read()),
  );

  late final LifeNestProvider<HospitalFacilityRepository>
  hospitalFacilityRepository = LifeNestProvider<HospitalFacilityRepository>(
    () => HospitalFacilityRepository(apiClient.read()),
  );

  late final LifeNestProvider<NestReelRepository> nestReelRepository =
      LifeNestProvider<NestReelRepository>(
        () => NestReelRepository(apiClient.read()),
      );

  late final LifeNestProvider<LifeNetworkRepository> lifeNetworkRepository =
      LifeNestProvider<LifeNetworkRepository>(
        () => LifeNetworkRepository(apiClient.read()),
      );

  late final LifeNestProvider<AssistantRepository> assistantRepository =
      LifeNestProvider<AssistantRepository>(
        () => AssistantRepository(apiClient.read()),
      );

  late final LifeNestProvider<FeatureFlagsRepository> featureFlagsRepository =
      LifeNestProvider<FeatureFlagsRepository>(
        () => FeatureFlagsRepository(apiClient.read()),
      );

  late final LifeNestProvider<ContentLicenseRepository> contentLicenseRepository =
      LifeNestProvider<ContentLicenseRepository>(
        () => ContentLicenseRepository(apiClient.read()),
      );

  late final LifeNestProvider<HealthVaultRepository> healthVaultRepository =
      LifeNestProvider<HealthVaultRepository>(
        () => HealthVaultRepository(apiClient.read()),
      );

  late final LifeNestProvider<AwarenessRepository> awarenessRepository =
      LifeNestProvider<AwarenessRepository>(
        () => AwarenessRepository(apiClient.read()),
      );

  late final LifeNestProvider<MedicalProviderDiscoveryRepository>
  medicalProviderDiscoveryRepository =
      LifeNestProvider<MedicalProviderDiscoveryRepository>(
        () => MedicalProviderDiscoveryRepository(apiClient.read()),
      );

  late final LifeNestProvider<HealthcareProviderMarketplaceRepository>
  healthcareProviderMarketplaceRepository =
      LifeNestProvider<HealthcareProviderMarketplaceRepository>(
        () => HealthcareProviderMarketplaceRepository(apiClient.read()),
      );

  late final LifeNestProvider<ProfessionalReviewTriageRepository>
  professionalReviewTriageRepository =
      LifeNestProvider<ProfessionalReviewTriageRepository>(
        () => ProfessionalReviewTriageRepository(apiClient.read()),
      );

  late final LifeNestProvider<ReportInterpretationRepository>
  reportInterpretationRepository =
      LifeNestProvider<ReportInterpretationRepository>(
        () => ReportInterpretationRepository(apiClient.read()),
      );

  late final LifeNestProvider<NotificationsRepository> notificationsRepository =
      LifeNestProvider<NotificationsRepository>(
        () => NotificationsRepository(apiClient.read()),
      );

  late final LifeNestProvider<ProtectedTransactionsRepository>
  protectedTransactionsRepository =
      LifeNestProvider<ProtectedTransactionsRepository>(
        () => ProtectedTransactionsRepository(apiClient.read()),
      );

  late final LifeNestProvider<PaymentRepository> paymentRepository =
      LifeNestProvider<PaymentRepository>(
        () => PaymentRepository(apiClient.read()),
      );

  late final LifeNestProvider<FeedRepository> feedRepository =
      LifeNestProvider<FeedRepository>(
        () => FeedRepository(apiClient.read()),
      );

  late final LifeNestProvider<SubscriptionRepository>
  subscriptionRepository = LifeNestProvider<SubscriptionRepository>(
    () => SubscriptionRepository(apiClient.read()),
  );

  late final LifeNestProvider<StorefrontRepository> storefrontRepository =
      LifeNestProvider<StorefrontRepository>(
        () => StorefrontRepository(apiClient.read()),
      );

  late final LifeNestProvider<ConsultationBookingRepository>
  consultationBookingRepository =
      LifeNestProvider<ConsultationBookingRepository>(
        () => ConsultationBookingRepository(apiClient.read()),
      );

  late final LifeNestProvider<PrescriptionRoutingRepository>
  prescriptionRoutingRepository =
      LifeNestProvider<PrescriptionRoutingRepository>(
        () => PrescriptionRoutingRepository(apiClient.read()),
      );

  late final LifeNestProvider<ClinicalDataGovernanceRepository>
  dataGovernanceRepository =
      LifeNestProvider<ClinicalDataGovernanceRepository>(
        () => ClinicalDataGovernanceRepository(apiClient.read()),
      );

  final GlobalKey<NavigatorState>? navigatorKey;

  late final LifeNestProvider<NotificationRouter> notificationRouter =
      LifeNestProvider<NotificationRouter>(
        () => NotificationRouter(
          navigatorKey: navigatorKey ?? GlobalKey<NavigatorState>(),
        ),
      );

  late final LifeNestProvider<FcmNotificationService> fcmNotificationService =
      LifeNestProvider<FcmNotificationService>(
        () => FcmNotificationService(
          apiClient: apiClient.read(),
          router: notificationRouter.read(),
        ),
      );

  LifeNestProviders({required this.config, this.navigatorKey});

  factory LifeNestProviders.fromEnvironment({
    GlobalKey<NavigatorState>? navigatorKey,
  }) {
    return LifeNestProviders(
      config: LifeNestServiceConfig.fromEnvironment(),
      navigatorKey: navigatorKey,
    );
  }

  factory LifeNestProviders.local({GlobalKey<NavigatorState>? navigatorKey}) {
    return LifeNestProviders(
      config: LifeNestServiceConfig.local(),
      navigatorKey: navigatorKey,
    );
  }

  T read<T>(LifeNestProvider<T> provider) {
    return provider.read();
  }

  void reset() {
    authSessionStore.reset();
    apiClient.reset();
    authRepository.reset();
    authSessionController.reset();
    websocketClient.reset();
    walletRepository.reset();
    searchRepository.reset();
    marketplaceDiscoveryRepository.reset();
    liveRoomRepository.reset();
    supportGroupRepository.reset();
    replayRepository.reset();
    moderationRepository.reset();
    adminEconomyRepository.reset();
    userProfileRepository.reset();
    creatorContentRepository.reset();
    hospitalFacilityRepository.reset();
    nestReelRepository.reset();
    lifeNetworkRepository.reset();
    assistantRepository.reset();
    featureFlagsRepository.reset();
    contentLicenseRepository.reset();
    healthVaultRepository.reset();
    awarenessRepository.reset();
    medicalProviderDiscoveryRepository.reset();
    healthcareProviderMarketplaceRepository.reset();
    professionalReviewTriageRepository.reset();
    reportInterpretationRepository.reset();
    notificationsRepository.reset();
    protectedTransactionsRepository.reset();
    paymentRepository.reset();
    feedRepository.reset();
    subscriptionRepository.reset();
    storefrontRepository.reset();
    consultationBookingRepository.reset();
    prescriptionRoutingRepository.reset();
    dataGovernanceRepository.reset();
    notificationRouter.reset();
    fcmNotificationService.reset();
  }

  Future<void> connectRealtimeSession() async {
    await websocketClient.read().connect();
  }

  Future<void> clearRealtimeSession() async {
    await websocketClient.read().close();
  }

  Future<bool> _refreshSession() async {
    final store = authSessionStore.read();
    final current = await store.read();
    if (current == null || current.refreshToken.isEmpty) {
      return false;
    }

    final refreshClient = ApiClient(
      baseUri: config.restBaseUri,
      defaultHeaders: config.defaultHeaders,
    );
    try {
      final refreshed = await LifeNestAuthRepository(
        refreshClient,
      ).refresh(refreshToken: current.refreshToken);
      await store.write(refreshed);
      return true;
    } finally {
      refreshClient.close();
    }
  }
}

bool get _requiresExplicitRemoteConfig {
  final normalized = _lifenestEnvironment.trim().toLowerCase();
  return _dartVmProduct ||
      normalized == 'production' ||
      normalized == 'staging';
}

Uri _parseRemoteUri(String name, String value) {
  final uri = Uri.tryParse(value);
  if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
    throw StateError('$name must be an absolute http or https URL.');
  }
  if (uri.scheme != 'http' && uri.scheme != 'https') {
    throw StateError('$name must use http or https.');
  }
  return uri;
}

Uri _withApiPath(Uri uri) {
  final path = uri.path.replaceAll(RegExp(r'/+$'), '');
  if (path == '/api' || path.endsWith('/api')) {
    return uri;
  }
  return uri.replace(path: path.isEmpty ? '/api' : '$path/api');
}

void _assertNotLocalUri(String name, Uri uri) {
  const localHosts = {'localhost', '127.0.0.1', '0.0.0.0', '::1'};
  if (localHosts.contains(uri.host.toLowerCase())) {
    throw StateError('$name must not point at localhost outside development.');
  }
}
