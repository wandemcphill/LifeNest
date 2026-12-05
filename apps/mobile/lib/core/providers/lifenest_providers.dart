import '../../features/analytics/data/analytics_repository.dart';
import '../../features/auth/data/auth_repository.dart';
import '../../features/auth/data/auth_session_controller.dart';
import '../../features/auth/data/secure_auth_session_store.dart';
import '../../features/awareness/data/awareness_repository.dart';
import '../../features/consultations/consultations.dart';
import '../../features/creator_studio/data/creator_scheduling_repository.dart';
import '../../features/creator_studio/data/creator_upload_moderation_repository.dart';
import '../../features/discovery/data/marketplace_discovery_repository.dart';
import '../../features/districts/data/district_home_repository.dart';
import '../../features/health_ai/health_ai.dart';
import '../../features/health_vault/health_vault.dart';
import '../../features/live/data/live_room_repository.dart';
import '../../features/live/data/replay_repository.dart';
import '../../features/live/data/support_group_repository.dart';
import '../../features/medical/medical.dart';
import '../../features/messages/data/messages_repository.dart';
import '../../features/moderation/data/member_report_repository.dart';
import '../../features/notifications/data/notifications_repository.dart';
import '../../features/profile/data/member_profile_repository.dart';
import '../../features/profile/data/profile_storage_repository.dart';
import '../../features/feed/data/nestreel_repository.dart';
import '../../features/protected_transactions/protected_transactions.dart';
import '../../features/search/data/search_repository.dart';
import '../../features/Vively/data/vively_repository.dart';
import '../../features/verification/data/member_verification_repository.dart';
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
        throw StateError(
          'LIFENEST_API_BASE_URL and LIFENEST_REALTIME_URL are required for '
          'LifeNest $_lifenestEnvironment runtime.',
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

  late final LifeNestProvider<ApiClient> apiClient =
      LifeNestProvider<ApiClient>(
        () => ApiClient(
          baseUri: config.restBaseUri,
          defaultHeaders: config.defaultHeaders,
        ),
      );

  late final LifeNestProvider<LifeNestWebSocketClient> websocketClient =
      LifeNestProvider<LifeNestWebSocketClient>(
        () => LifeNestWebSocketClient(
          uri: config.realtimeUri,
          socketPath: config.realtimePath,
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

  late final LifeNestProvider<AnalyticsRepository> analyticsRepository =
      LifeNestProvider<AnalyticsRepository>(
        () => AnalyticsRepository(apiClient.read()),
      );

  late final LifeNestProvider<MarketplaceDiscoveryRepository>
  marketplaceDiscoveryRepository =
      LifeNestProvider<MarketplaceDiscoveryRepository>(
        () => MarketplaceDiscoveryRepository(apiClient.read()),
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

  late final LifeNestProvider<NestReelRepository> nestReelRepository =
      LifeNestProvider<NestReelRepository>(
        () => NestReelRepository(apiClient.read()),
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

  late final LifeNestProvider<MessagesRepository> messagesRepository =
      LifeNestProvider<MessagesRepository>(
        () => MessagesRepository(apiClient.read()),
      );

  late final LifeNestProvider<ProtectedTransactionsRepository>
  protectedTransactionsRepository =
      LifeNestProvider<ProtectedTransactionsRepository>(
        () => ProtectedTransactionsRepository(apiClient.read()),
      );

  late final LifeNestProvider<HospitalReviewQueueRepository>
  hospitalReviewQueueRepository =
      LifeNestProvider<HospitalReviewQueueRepository>(
        () => HospitalReviewQueueRepository(apiClient.read()),
      );

  late final LifeNestProvider<VivelyRepository> vivelyRepository =
      LifeNestProvider<VivelyRepository>(
        () => VivelyRepository(apiClient.read()),
      );

  late final LifeNestProvider<DistrictHomeRepository> thrivemenHomeRepository =
      LifeNestProvider<DistrictHomeRepository>(
        () => DistrictHomeRepository(
          apiClient.read(),
          homePath: DistrictHomeRepository.thriveMenHomePath,
        ),
      );

  late final LifeNestProvider<DistrictHomeRepository> fitCircleHomeRepository =
      LifeNestProvider<DistrictHomeRepository>(
        () => DistrictHomeRepository(
          apiClient.read(),
          homePath: DistrictHomeRepository.fitCircleHomePath,
        ),
      );

  late final LifeNestProvider<CreatorUploadModerationRepository>
  creatorUploadModerationRepository =
      LifeNestProvider<CreatorUploadModerationRepository>(
        () => CreatorUploadModerationRepository(apiClient.read()),
      );

  late final LifeNestProvider<CreatorSchedulingRepository>
  creatorSchedulingRepository = LifeNestProvider<CreatorSchedulingRepository>(
    () => CreatorSchedulingRepository(apiClient.read()),
  );

  late final LifeNestProvider<LifeNestAuthSessionStore> authSessionStore =
      LifeNestProvider<LifeNestAuthSessionStore>(
        SecureLifeNestAuthSessionStore.new,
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
      apiClient: apiClient.read(),
      websocketClient: websocketClient.read(),
      onSessionCleared: () async {
        // Drop user-scoped repository caches so the next signed-in member
        // cannot read the previous identity's in-memory state.
        resetUserScopedCaches();
      },
    ),
  );

  late final LifeNestProvider<ProfileStorageRepository>
  profileStorageRepository = LifeNestProvider<ProfileStorageRepository>(
    () => ProfileStorageRepository(apiClient.read()),
  );

  late final LifeNestProvider<MemberProfileRepository> memberProfileRepository =
      LifeNestProvider<MemberProfileRepository>(
        () => MemberProfileRepository(apiClient.read()),
      );

  late final LifeNestProvider<MemberReportRepository> memberReportRepository =
      LifeNestProvider<MemberReportRepository>(
        () => MemberReportRepository(apiClient.read()),
      );

  late final LifeNestProvider<MemberVerificationRepository>
  memberVerificationRepository = LifeNestProvider<MemberVerificationRepository>(
    () => MemberVerificationRepository(apiClient.read()),
  );

  LifeNestProviders({required this.config});

  factory LifeNestProviders.fromEnvironment() {
    return LifeNestProviders(config: LifeNestServiceConfig.fromEnvironment());
  }

  factory LifeNestProviders.local() {
    return LifeNestProviders(config: LifeNestServiceConfig.local());
  }

  T read<T>(LifeNestProvider<T> provider) {
    return provider.read();
  }

  void resetUserScopedCaches() {
    walletRepository.reset();
    searchRepository.reset();
    analyticsRepository.reset();
    marketplaceDiscoveryRepository.reset();
    liveRoomRepository.reset();
    supportGroupRepository.reset();
    replayRepository.reset();
    nestReelRepository.reset();
    healthVaultRepository.reset();
    awarenessRepository.reset();
    medicalProviderDiscoveryRepository.reset();
    healthcareProviderMarketplaceRepository.reset();
    professionalReviewTriageRepository.reset();
    reportInterpretationRepository.reset();
    notificationsRepository.reset();
    messagesRepository.reset();
    protectedTransactionsRepository.reset();
    hospitalReviewQueueRepository.reset();
    vivelyRepository.reset();
    thrivemenHomeRepository.reset();
    fitCircleHomeRepository.reset();
    creatorUploadModerationRepository.reset();
    creatorSchedulingRepository.reset();
    profileStorageRepository.reset();
    memberProfileRepository.reset();
    memberReportRepository.reset();
    memberVerificationRepository.reset();
  }

  void reset() {
    apiClient.reset();
    websocketClient.reset();
    resetUserScopedCaches();
    authSessionStore.reset();
    authRepository.reset();
    authSessionController.reset();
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
