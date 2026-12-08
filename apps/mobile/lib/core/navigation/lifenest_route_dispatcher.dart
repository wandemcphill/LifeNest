import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../features/account/ui/account_route_screens.dart';
import '../../features/analytics/data/analytics_repository.dart';
import '../../features/analytics/ui/analytics_overview_screen.dart';
import '../../features/auth/data/auth_repository.dart';
import '../../features/auth/data/auth_session_controller.dart';
import '../../features/auth/data/secure_auth_session_store.dart';
import '../../features/auth/ui/auth_route_screens.dart';
import '../../features/awareness/ui/awareness_blood_shell.dart';
import '../../features/consultations/consultations.dart';

import '../../features/admin/ui/admin_dashboard.dart';
import '../../features/auth/ui/auth_welcome.dart';
import '../../features/care/data/crisis_support_repository.dart';
import '../../features/care_circle/care_circle.dart';
import '../../features/care/ui/crisis_support_screen.dart';
import '../../features/herbalnest/screens/herbal_market_screen.dart';
import '../../features/launch/ui/splash_launch.dart';
import '../../features/moderation/data/moderation_case_repository.dart';
import '../../features/moderation/ui/moderation_case_detail.dart';
import '../../features/navigation/ui/deep_link_fallback.dart';
import '../../features/nextgen/nextgen.dart';
import '../../features/storefronts/ui/product_detail_screen.dart';
import '../../features/support/ui/support_moderator_queue.dart';
import '../../features/verification/data/verification_appeal_repository.dart';
import '../../features/verification/ui/verification_appeal.dart';
import '../../features/discovery/data/marketplace_discovery_repository.dart';
import '../../features/health_ai/health_ai.dart';
import '../../features/feed/data/nestreel_repository.dart';
import '../../features/live/data/live_room_repository.dart';
import '../../features/live/data/replay_repository.dart';
import '../../features/live/data/support_group_repository.dart';
import '../../features/wallet/data/wallet_repository.dart';
import '../../features/landing/ui/signed_out_landing.dart';
import '../../features/profile/data/member_profile_repository.dart';
import '../../features/profile/data/profile_storage_repository.dart';
import '../../features/profile/ui/creator_profile_preview_screen.dart';
import '../../features/profile/ui/profile_setup_screen.dart';
import '../../features/wallet/data/payment_intent_repository.dart';
import '../../features/wallet/ui/wallet_route_screens.dart';
import '../../features/rooms/ui/live_room_stage_screens.dart';
import '../../features/rooms/ui/live_rooms_board.dart';
import '../../features/rooms/ui/replay_status_screens.dart';
import '../../features/support/ui/anonymous_support_thread_screen.dart';
import '../../features/awareness/data/awareness_repository.dart';
import '../../features/creator_studio/data/creator_scheduling_repository.dart';
import '../../features/creator_studio/data/creator_upload_moderation_repository.dart';
import '../../features/creator_studio/screens/creator_library_screens.dart';
import '../../features/creator_studio/screens/creator_studio_screen.dart';
import '../../features/discovery/ui/discovery_highlights_screen.dart';
import '../../features/discovery/ui/topic_detail_screen.dart';
import '../../features/districts/data/district_home_repository.dart';
import '../../features/districts/ui/district_detail_screen.dart';
import '../../features/districts/ui/district_experience_home.dart';
import '../../features/feed/ui/fyp_reels_shell.dart';
import '../../features/home/ui/home_feed_shell.dart';
import '../../features/health_vault/health_vault.dart';
import '../../features/medical/medical.dart';
import '../../features/messages/data/messages_repository.dart';
import '../../features/messages/ui/direct_message_thread_screen.dart';
import '../../features/messages/ui/messages_inbox_screen.dart';
import '../../features/moderation/data/member_report_repository.dart';
import '../../features/moderation/ui/report_content_screen.dart';
import '../../features/notifications/data/notifications_repository.dart';
import '../../features/notifications/notification_screen.dart';
import '../../features/protected_transactions/protected_transactions.dart';
import '../../features/route_previews/route_previews.dart';
import '../../features/search/data/search_repository.dart';
import '../../features/search/ui/global_search_shell.dart';
import '../../features/settings/ui/privacy_consent_screen.dart';
import '../../features/storefronts/data/storefront_cart_repository.dart';
import '../../features/storefronts/ui/member_cart_screen.dart';
import '../../features/storefronts/ui/member_checkout_screen.dart';
import '../../features/storefronts/ui/order_status_screen.dart';
import '../../features/storefronts/ui/storefront_route_screens.dart';
import '../../features/tipping/screens/tip_sheet.dart';
import '../../features/Vively/data/vively_repository.dart';
import '../../features/Vively/ui/vively_home_screen.dart';
import '../../features/verification/data/member_verification_repository.dart';
import '../../features/verification/ui/verification_submit_screen.dart';
import '../network/api_client.dart';
import '../providers/lifenest_providers.dart';
import '../widgets/lifenest_primitives.dart';
import 'lifenest_route_registry.dart';

class LifeNestRouteDispatchSummary {
  final int totalRoutes;
  final int scaffoldedRoutes;
  final int plannedPreviewRoutes;
  final int reviewGatedPlaceholderRoutes;

  const LifeNestRouteDispatchSummary({
    required this.totalRoutes,
    required this.scaffoldedRoutes,
    required this.plannedPreviewRoutes,
    required this.reviewGatedPlaceholderRoutes,
  });

  factory LifeNestRouteDispatchSummary.fromRoutes(
    Iterable<LifeNestUiRoute> routes,
  ) {
    var totalRoutes = 0;
    var scaffoldedRoutes = 0;
    var plannedPreviewRoutes = 0;
    var reviewGatedPlaceholderRoutes = 0;

    for (final route in routes) {
      totalRoutes += 1;
      switch (route.effectiveStatus) {
        case LifeNestUiRouteStatus.scaffolded:
          scaffoldedRoutes += 1;
        case LifeNestUiRouteStatus.sourceOnlyPlanned:
          plannedPreviewRoutes += 1;
        case LifeNestUiRouteStatus.reviewGatedPlaceholder:
          reviewGatedPlaceholderRoutes += 1;
      }
    }

    return LifeNestRouteDispatchSummary(
      totalRoutes: totalRoutes,
      scaffoldedRoutes: scaffoldedRoutes,
      plannedPreviewRoutes: plannedPreviewRoutes,
      reviewGatedPlaceholderRoutes: reviewGatedPlaceholderRoutes,
    );
  }

  int get previewRoutes => plannedPreviewRoutes + reviewGatedPlaceholderRoutes;

  bool get isComplete =>
      totalRoutes ==
      scaffoldedRoutes + plannedPreviewRoutes + reviewGatedPlaceholderRoutes;

  String get splitLabel =>
      '$scaffoldedRoutes scaffolded / $plannedPreviewRoutes planned previews / '
      '$reviewGatedPlaceholderRoutes review-gated';
}

class LifeNestRouteDispatcher {
  static const routeCatalogPath = '/routes';
  static const healthVaultPath = '/health-vault';
  static const awarenessPath = '/awareness';
  static const awarenessBloodPath = '/awareness/blood';
  static const bloodNetworkPath = '/blood';
  static const protectedCheckoutPath = '/protected-checkout';
  static const visitSafetyPath = '/visit-safety';
  static const healthcareProviderMarketplacePath =
      '/medical/provider-marketplace';
  static final LifeNestProviders _defaultProviders =
      LifeNestProviders.fromEnvironment();
  static final LifeNestRouteDependencies _defaultRouteDependencies =
      LifeNestRouteDependencies.fromProviders(_defaultProviders);

  static const _publicRoutePaths = <String>{
    '/',
    '/home',
    '/app',
    '/launch',
    '/auth/welcome',
    '/auth/sign-in',
    '/auth/create-account',
    '/auth/verify-contact',
    '/auth/password-recovery',
    routeCatalogPath,
    LifeNestUiRouteRegistry.fallbackPath,
  };

  static const _rejectedAccountIds = <String>{'demo-user', 'preview-user'};

  static const _concreteSurfaceScreenIds = <String>{
    LifeNestUiRouteRegistry.rootShellScreenId,
    LifeNestUiRouteRegistry.searchOverlayScreenId,
    'S011',
    'S013',
    'S014',
    'S015',
    'S016',
    'S017',
    'S018',
    'S022',
    'S023',
    'S024',
    'S025',
    'S027',
    'S028',
    'S029',
    'S030',
    'S031',
    'S032',
    'S033',
    'S034',
    'S035',
    'S036',
    'S037',
    'S038',
    'S039',
    'S040',
    'S041',
    'S042',
    'S043',
    'S044',
    'S045',
    'S046',
    'S047',
    'S048',
    'S049',
    'S050',
    'S053',
    'S056',
    'S057',
    'S058',
    'S059',
    'S051',
    'S052',
    'S054',
    'S055',
    'S001',
    'S002',
    'S008',
    'S012',
    'S019',
    'S020',
    'S021',
    'S026',
    'S060',
    'S061',
    'S062',
    'S063',
    'S064',
    'S065',
    'S066',
    'S067',
    'S068',
    'S070',
    'S071',
    'S073',
    'S074',
    'S075',
    'S076',
    'S003',
    'S004',
    'S005',
    'S006',
    'S007',
    'S069',
    'S072',
    'S077',
    'S078',
    'S079',
    'S080',
    'S091',
    'S092',
    'S081',
    'S082',
    'S083',
    'S084',
    'S085',
    'S086',
    'S087',
    'S088',
    'S089',
    'S090',
  };

  const LifeNestRouteDispatcher._();

  static LifeNestRouteDispatchSummary get dispatchSummary =>
      LifeNestRouteDispatchSummary.fromRoutes(LifeNestUiRouteRegistry.routes);

  static Route<dynamic> Function(RouteSettings) onGenerateRouteWithProviders(
    LifeNestProviders providers, {
    String notificationUserId = '',
  }) {
    return onGenerateRouteWithDependencies(
      LifeNestRouteDependencies.fromProviders(
        providers,
        notificationUserId: notificationUserId,
      ),
    );
  }

  static Route<dynamic> Function(RouteSettings) onGenerateRouteWithDependencies(
    LifeNestRouteDependencies dependencies,
  ) {
    return (settings) =>
        _onGenerateRoute(settings, fallbackDependencies: dependencies);
  }

  static Route<dynamic> onGenerateRoute(RouteSettings settings) {
    return _onGenerateRoute(
      settings,
      fallbackDependencies: _defaultRouteDependencies,
    );
  }

  static Route<dynamic> _onGenerateRoute(
    RouteSettings settings, {
    LifeNestRouteDependencies? fallbackDependencies,
  }) {
    final routeName = settings.name ?? '/';
    final normalizedRouteName = LifeNestUiRouteRegistry.normalizeLocation(
      routeName,
    );
    final dependencies =
        LifeNestRouteDependencies.fromArguments(settings.arguments) ??
        fallbackDependencies;

    if (!_isPublicRoute(normalizedRouteName) &&
        !_hasLiveSession(dependencies)) {
      return MaterialPageRoute<void>(
        settings: settings,
        builder: (_) => SignInScreen(
          repository: _auth(dependencies),
          sessionStore: _authSession(dependencies),
          sessionController: _authSessionController(dependencies),
        ),
      );
    }

    if (normalizedRouteName == routeCatalogPath) {
      return MaterialPageRoute<void>(
        settings: settings,
        builder: (_) => const LifeNestRouteCatalogScreen(),
      );
    }

    final standaloneSurface = _standaloneSurfaceFor(
      routeName,
      normalizedRouteName,
      dependencies: dependencies,
    );
    if (standaloneSurface != null) {
      return MaterialPageRoute<void>(
        settings: settings,
        builder: (_) => standaloneSurface,
      );
    }

    final resolution = LifeNestUiRouteRegistry.resolve(routeName);
    return MaterialPageRoute<void>(
      settings: settings,
      builder: (_) => buildRoute(
        resolution,
        dependencies: dependencies,
        routeLocation: routeName,
      ),
    );
  }

  static Widget buildRoute(
    LifeNestRouteResolution resolution, {
    LifeNestRouteDependencies? dependencies,
    String? routeLocation,
  }) {
    final route = resolution.route;
    if (resolution.isFallback &&
        route.screenId == LifeNestUiRouteRegistry.fallbackScreenId) {
      return DeepLinkFallbackScreen(
        fallback: resolution.fallback,
        attemptedLocation:
            resolution.fallback?.attemptedLocation ?? routeLocation,
        reason: resolution.fallback?.reason,
        signedIn: _routeSignedIn(dependencies),
      );
    }

    if (routesToPreview(resolution)) {
      return LifeNestRoutePreviewScreen(
        resolution: resolution,
        routeCatalogPath: routeCatalogPath,
      );
    }

    if (route.screenId == LifeNestUiRouteRegistry.rootShellScreenId) {
      final providers = dependencies?.providers ?? _defaultProviders;
      return LifeNestEntryGate(
        providers: providers,
        notificationUserId: dependencies?.notificationUserId ?? '',
        startSignedIn: dependencies?.startSignedIn ?? false,
      );
    }

    final surface = _scaffoldedSurfaceFor(
      route,
      dependencies: dependencies,
      routeLocation: routeLocation,
    );
    if (surface == null) {
      return LifeNestRoutePreviewScreen(
        resolution: resolution,
        routeCatalogPath: routeCatalogPath,
      );
    }

    if (route.screenId == LifeNestUiRouteRegistry.searchOverlayScreenId) {
      return surface;
    }

    return LifeNestRoutedSurfaceFrame(route: route, child: surface);
  }

  static bool routesToPreview(LifeNestRouteResolution resolution) {
    final route = resolution.route;
    if (route.effectiveStatus != LifeNestUiRouteStatus.scaffolded) {
      return true;
    }

    return !_concreteSurfaceScreenIds.contains(route.screenId);
  }

  static Widget? _scaffoldedSurfaceFor(
    LifeNestUiRoute route, {
    LifeNestRouteDependencies? dependencies,
    String? routeLocation,
  }) {
    return switch (route.screenId) {
      'S010' => GlobalSearchShell(
        searchRepository: _search(dependencies),
        repository: dependencies?.marketplaceDiscoveryRepository,
      ),
      'S011' => NotificationScreen(
        repository: dependencies?.notificationsRepository,
        userId: dependencies?.notificationUserId,
      ),
      'S013' => HomeFeedShell(
        activeDistrict: DistrictRegistry.vively,
        nestReelRepository: _nestReels(dependencies),
        discoveryRepository: dependencies?.marketplaceDiscoveryRepository,
        liveRoomRepository: _liveRooms(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S014' => FypReelsShell(repository: _nestReels(dependencies)),
      'S015' => FollowingFeedScreen(repository: _nestReels(dependencies)),
      'S017' => _VivelyRoutedHome(repository: _vively(dependencies)),
      'S016' => DiscoveryHighlightsScreen(
        repository: dependencies?.marketplaceDiscoveryRepository,
      ),
      'S023' => DistrictDetailScreen(
        districtId:
            _routeParameter(route.path, routeLocation, 'districtId') ?? '',
        discoveryRepository: dependencies?.marketplaceDiscoveryRepository,
        thriveMenRepository: _thrivemen(dependencies),
        fitCircleRepository: _fitCircle(dependencies),
      ),
      'S024' => TopicDetailScreen(
        topicId: _routeParameter(route.path, routeLocation, 'topicId') ?? '',
        discoveryRepository: dependencies?.marketplaceDiscoveryRepository,
      ),
      'S018' => DistrictExperienceHome(
        districtLabel: DistrictRegistry.thriveMen.label,
        districtId: DistrictRegistry.thriveMen.id,
        repository: _thrivemen(dependencies),
      ),
      'S022' => DistrictExperienceHome(
        districtLabel: DistrictRegistry.fitCircle.label,
        districtId: DistrictRegistry.fitCircle.id,
        repository: _fitCircle(dependencies),
      ),
      'S025' => CreatorProfilePreviewScreen(
        creatorId:
            _routeParameter(route.path, routeLocation, 'creatorId') ?? '',
        discoveryRepository: dependencies?.marketplaceDiscoveryRepository,
      ),
      'S042' => CreatorStudioScreen(
        moderationRepository: _creatorUploadModeration(dependencies),
      ),
      'S045' => WalletOverviewScreen(
        walletRepository: _wallet(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S046' => AddMoneyScreen(
        walletRepository: _wallet(dependencies),
        payments: _payments(dependencies),
        accountId: _signedInAccountId(dependencies),
        providerCode: _queryParameter(routeLocation, 'provider'),
      ),
      'S047' => const PaymentProvidersScreen(),
      'S048' => PaymentStatusScreen(
        paymentId: _parameter(route, routeLocation, 'paymentId') ?? '',
        walletRepository: _wallet(dependencies),
        payments: _payments(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S049' => TransactionDetailScreen(
        transactionId: _parameter(route, routeLocation, 'transactionId') ?? '',
        walletRepository: _wallet(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S050' => TipsHistoryScreen(
        walletRepository: _wallet(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S053' => PayoutReviewStatusScreen(
        payoutId: _parameter(route, routeLocation, 'payoutId') ?? '',
        walletRepository: _wallet(dependencies),
      ),
      'S057' => MemberCartScreen(
        repository: _storefrontCarts(dependencies),
        customerId: _signedInAccountId(dependencies),
      ),
      'S058' => MemberCheckoutScreen(
        repository: _storefrontCarts(dependencies),
        payments: _payments(dependencies),
        customerId: _signedInAccountId(dependencies),
      ),
      'S059' => OrderStatusScreen(
        orderId: _routeParameter(route.path, routeLocation, 'orderId') ?? '',
        repository: _storefrontCarts(dependencies),
      ),
      'S051' => PayoutOverviewScreen(
        walletRepository: _wallet(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S052' => PayoutRequestScreen(
        walletRepository: _wallet(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S054' => StorefrontDirectoryScreen(
        repository: _storefrontCarts(dependencies),
      ),
      'S055' => StorefrontCatalogScreen(
        storefrontId:
            _routeParameter(route.path, routeLocation, 'storefrontId') ?? '',
        repository: _storefrontCarts(dependencies),
        customerId: _signedInAccountId(dependencies),
      ),
      'S075' => AnalyticsOverviewScreen(
        title: 'Platform analytics',
        repository: _analytics(dependencies),
      ),
      'S076' => AnalyticsOverviewScreen(
        title: 'Creator metrics',
        repository: _analytics(dependencies),
        creatorMode: true,
        creatorId: _routeParameter(route.path, routeLocation, 'creatorId'),
      ),
      'S027' => _focusedRoomsBoard(dependencies, LiveRoomsBoardFocus.liveRooms),
      'S033' => _focusedRoomsBoard(
        dependencies,
        LiveRoomsBoardFocus.supportGroups,
      ),
      'S038' => _focusedRoomsBoard(dependencies, LiveRoomsBoardFocus.replays),
      'S028' => LiveRoomPage(
        roomId: _routeParameter(route.path, routeLocation, 'roomId') ?? '',
        repository: _liveRooms(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S029' => LiveRoomHostScreen(
        roomId: _routeParameter(route.path, routeLocation, 'roomId') ?? '',
        repository: _liveRooms(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S030' => RequestToSpeakScreen(
        roomId: _routeParameter(route.path, routeLocation, 'roomId') ?? '',
        repository: _liveRooms(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S031' => _LiveRoomTipRoute(
        roomId: _routeParameter(route.path, routeLocation, 'roomId') ?? '',
        adapter: _appreciationAdapter(
          dependencies,
          roomId: _routeParameter(route.path, routeLocation, 'roomId'),
        ),
      ),
      'S032' => LiveReconnectScreen(repository: _liveRooms(dependencies)),
      'S034' => SupportGroupPage(
        groupId: _routeParameter(route.path, routeLocation, 'groupId') ?? '',
        repository: _supportGroups(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S035' => AnonymousSupportThreadScreen(
        threadId: _routeParameter(route.path, routeLocation, 'threadId') ?? '',
        repository: _supportGroups(dependencies),
        accountId: _signedInAccountId(dependencies),
      ),
      'S039' => ReplayDetailPage(
        replayId: _routeParameter(route.path, routeLocation, 'replayId') ?? '',
        repository: _replays(dependencies),
      ),
      'S040' => ReplayProcessingScreen(
        replayId: _routeParameter(route.path, routeLocation, 'replayId') ?? '',
        repository: _replays(dependencies),
      ),
      'S041' => ReplayLockedScreen(
        replayId: _routeParameter(route.path, routeLocation, 'replayId') ?? '',
        repository: _replays(dependencies),
      ),
      'S043' => CreatorContentScreen(
        repository: _creatorUploadModeration(dependencies),
        creatorId: _signedInAccountId(dependencies),
      ),
      'S044' => CreatorSchedulingScreen(
        scheduling: _creatorScheduling(dependencies),
        liveRooms: _liveRooms(dependencies),
        creatorId: _signedInAccountId(dependencies),
      ),
      'S003' => SignInScreen(
        repository: _auth(dependencies),
        sessionStore: _authSession(dependencies),
        sessionController: _authSessionController(dependencies),
      ),
      'S004' => CreateAccountScreen(
        repository: _auth(dependencies),
        sessionStore: _authSession(dependencies),
        sessionController: _authSessionController(dependencies),
      ),
      'S005' => VerifyContactScreen(repository: _auth(dependencies)),
      'S006' => PasswordRecoveryScreen(
        repository: _auth(dependencies),
        sessionStore: _authSession(dependencies),
        sessionController: _authSessionController(dependencies),
      ),
      'S007' => ProfileSetupScreen(
        profileRepository: _memberProfiles(dependencies),
        storageRepository: _profileStorage(dependencies),
        userId: _signedInAccountId(dependencies),
      ),
      'S069' => VerificationSubmitScreen(
        repository: _memberVerification(dependencies),
        subjectId: _signedInAccountId(dependencies),
      ),
      'S072' => ReportContentScreen(repository: _memberReports(dependencies)),
      'S077' => AccountSettingsScreen(
        accountId: _signedInAccountId(dependencies),
        notificationUserId: dependencies?.notificationUserId,
        providers: dependencies?.providers,
        sessionController: _authSessionController(dependencies),
        startSignedIn: dependencies?.startSignedIn ?? false,
      ),
      'S078' => PrivacyConsentScreen(
        profileRepository: _memberProfiles(dependencies),
        userId: _signedInAccountId(dependencies),
      ),
      'S080' => MessagesInboxScreen(
        repository: dependencies?.messagesRepository,
      ),
      'S091' => DirectMessageThreadScreen(
        threadId: _routeParameter(route.path, routeLocation, 'threadId') ?? '',
        repository: dependencies?.messagesRepository,
      ),
      'S092' => CareCircleScreen(
        apiClient: _apiClient(dependencies),
        sessionStore: _authSession(dependencies),
      ),
      'S081' => ProtectedCheckoutScreen(
        repository: dependencies?.protectedTransactionsRepository,
      ),
      'S082' => EscrowDetailScreen(
        repository: dependencies?.protectedTransactionsRepository,
        transactionId: _routeParameter(
          route.path,
          routeLocation,
          'transactionId',
        ),
      ),
      'S083' => EscrowReleaseScreen(
        repository: dependencies?.protectedTransactionsRepository,
        transactionId: _routeParameter(
          route.path,
          routeLocation,
          'transactionId',
        ),
      ),
      'S084' => ProtectedDisputeScreen(
        repository: dependencies?.protectedTransactionsRepository,
        transactionId: _routeParameter(
          route.path,
          routeLocation,
          'transactionId',
        ),
      ),
      'S085' => VisitSafetyScreen(
        repository: dependencies?.protectedTransactionsRepository,
      ),
      'S001' => const SplashLaunchScreen(),
      'S002' => const AuthWelcomeScreen(),
      'S008' => DistrictPickerScreen(
        repository: _memberProfiles(dependencies),
        userId: _signedInAccountId(dependencies),
      ),
      'S012' => DeepLinkFallbackScreen(
        attemptedLocation: routeLocation,
        signedIn: _routeSignedIn(dependencies),
      ),
      'S019' => NextGenHomeScreen(repository: _nextGen(dependencies)),
      'S020' => MedsphereHomeScreen(
        consultations: _consultations(dependencies),
        facilities: _facilities(dependencies),
        content: _contentDetail(dependencies),
      ),
      'S021' => HerbalNestHomeScreen(
        repository: _storefrontCarts(dependencies),
      ),
      'S026' => ContentDetailScreen(
        contentId:
            _routeParameter(route.path, routeLocation, 'contentId') ?? '',
        repository: _contentDetail(dependencies),
      ),
      'S036' => SupportGroupPage(
        groupId: _routeParameter(route.path, routeLocation, 'groupId') ?? '',
        repository: _supportGroups(dependencies),
        accountId: _signedInAccountId(dependencies),
        liveSession: true,
      ),
      'S086' => HealthVaultShell(repository: _healthVault(dependencies)),
      'S087' => AwarenessBloodShell(repository: _awareness(dependencies)),
      'S088' => HealthAiReportInterpretationScreen(
        request: HealthAiReportInterpretationScreen.requestFromLocation(
          routeLocation ?? healthAiReportInterpretationRoutePath,
        ),
        interpretationId:
            HealthAiReportInterpretationScreen.interpretationIdFromLocation(
          routeLocation ?? healthAiReportInterpretationRoutePath,
        ),
        repository: dependencies?.reportInterpretationRepository,
      ),
      'S089' => MedicalProviderDiscoveryResultsScreen(
        query: MedicalProviderDiscoveryQuery.fromLocation(
          routeLocation ?? medicalProviderDiscoveryRoutePath,
        ),
        repository: dependencies?.medicalProviderDiscoveryRepository,
      ),
      'S090' => HealthcareProviderMarketplaceScreen(
        repository: dependencies?.healthcareProviderMarketplaceRepository,
        professionalId: _providerMarketplaceProfessionalId(
          routeLocation ?? healthcareProviderMarketplacePath,
          dependencies,
        ),
      ),
      'S037' => SupportModeratorQueueScreen(
        repository: _moderationCases(dependencies),
      ),
      'S056' => ProductDetailScreen(
        productId:
            _routeParameter(route.path, routeLocation, 'productId') ?? '',
        repository: _storefrontCarts(dependencies),
        customerId: _signedInAccountId(dependencies),
      ),
      'S060' => ConsultationDirectoryScreen(
        repository: _consultations(dependencies),
        patientId: _signedInAccountId(dependencies),
      ),
      'S061' => ProfessionalProfileScreen(
        professionalId:
            _routeParameter(route.path, routeLocation, 'professionalId') ?? '',
        repository: _consultations(dependencies),
      ),
      'S062' => BookConsultationScreen(
        repository: _consultations(dependencies),
        marketplaceRepository:
            dependencies?.healthcareProviderMarketplaceRepository,
        patientId:
            _queryParameter(routeLocation, 'patientId') ??
            _signedInAccountId(dependencies),
        currentUserId: _signedInAccountId(dependencies),
        professionalId: _queryParameter(routeLocation, 'professionalId'),
        apiClient: _apiClient(dependencies),
        sessionStore: _authSession(dependencies),
      ),
      'S063' => ConsultationDetailScreen(
        consultationId:
            _routeParameter(route.path, routeLocation, 'consultationId') ?? '',
        repository: _consultations(dependencies),
        attachments: _consultationAttachments(dependencies),
      ),
      'S064' => VideoConsultationLobbyScreen(
        consultationId:
            _routeParameter(route.path, routeLocation, 'consultationId') ?? '',
        participantId: _signedInAccountId(dependencies),
        consultations: _consultations(dependencies),
        video: _consultationVideo(dependencies),
      ),
      'S065' => VideoConsultationSessionScreen(
        consultationId:
            _routeParameter(route.path, routeLocation, 'consultationId') ?? '',
        participantId: _signedInAccountId(dependencies),
        video: _consultationVideo(dependencies),
        consultations: _consultations(dependencies),
        liveRooms: _liveRooms(dependencies),
      ),
      'S066' => PrescriptionDetailScreen(
        prescriptionId:
            _routeParameter(route.path, routeLocation, 'prescriptionId') ?? '',
        repository: _consultations(dependencies),
      ),
      'S067' => FacilityDirectoryScreen(repository: _facilities(dependencies)),
      'S068' => FacilityProfileScreen(
        facilityId:
            _routeParameter(route.path, routeLocation, 'facilityId') ?? '',
        repository: _facilities(dependencies),
      ),
      'S070' => VerificationAppealScreen(
        appealId: _routeParameter(route.path, routeLocation, 'appealId') ?? '',
        repository: _verificationAppeals(dependencies),
      ),
      'S071' => CrisisSupportScreen(repository: _crisis(dependencies)),
      'S073' => ModerationCaseDetailScreen(
        caseId: _routeParameter(route.path, routeLocation, 'caseId') ?? '',
        repository: _moderationCases(dependencies),
      ),
      'S074' => AdminDashboardScreen(
        cases: _moderationCases(dependencies),
        appeals: _verificationAppeals(dependencies),
        protectedTransactions: dependencies?.protectedTransactionsRepository,
        hospitals: dependencies?.hospitalReviewQueueRepository,
        payouts: _wallet(dependencies),
        rooms: _analytics(dependencies),
      ),
      'S079' => ParentGuardianConsentScreen(
        accountId: _signedInAccountId(dependencies),
        profiles: _memberProfiles(dependencies),
      ),
      _ => null,
    };
  }

  static LiveRoomsBoard _focusedRoomsBoard(
    LifeNestRouteDependencies? dependencies,
    LiveRoomsBoardFocus focus,
  ) {
    return LiveRoomsBoard(
      liveRoomRepository: _liveRooms(dependencies),
      supportGroupRepository: _supportGroups(dependencies),
      replayRepository: _replays(dependencies),
      accountId: _signedInAccountId(dependencies),
      focus: focus,
    );
  }

  static Widget? _standaloneSurfaceFor(
    String routeName,
    String normalizedRouteName, {
    LifeNestRouteDependencies? dependencies,
  }) {
    return switch (normalizedRouteName) {
      healthVaultPath => HealthVaultShell(
        repository: _healthVault(dependencies),
      ),
      awarenessPath || awarenessBloodPath || bloodNetworkPath =>
        AwarenessBloodShell(repository: _awareness(dependencies)),
      protectedCheckoutPath => ProtectedCheckoutScreen(
        repository: dependencies?.protectedTransactionsRepository,
      ),
      visitSafetyPath => VisitSafetyScreen(
        repository: dependencies?.protectedTransactionsRepository,
      ),
      healthAiReportInterpretationRoutePath =>
        HealthAiReportInterpretationScreen(
          request: HealthAiReportInterpretationScreen.requestFromLocation(
            routeName,
          ),
          interpretationId:
              HealthAiReportInterpretationScreen.interpretationIdFromLocation(
            routeName,
          ),
          repository: dependencies?.reportInterpretationRepository,
        ),
      medicalProviderDiscoveryRoutePath =>
        MedicalProviderDiscoveryResultsScreen(
          query: MedicalProviderDiscoveryQuery.fromLocation(routeName),
          repository: dependencies?.medicalProviderDiscoveryRepository,
        ),
      healthcareProviderMarketplacePath => HealthcareProviderMarketplaceScreen(
        repository: dependencies?.healthcareProviderMarketplaceRepository,
        professionalId: _providerMarketplaceProfessionalId(
          routeName,
          dependencies,
        ),
      ),
      professionalReviewTriageRoutePath => ProfessionalReviewTriageScreen(
        query: ProfessionalReviewTriageQuery.fromLocation(routeName),
        repository: dependencies?.professionalReviewTriageRepository,
      ),
      _ => null,
    };
  }

  static ApiClient _apiClient(LifeNestRouteDependencies? dependencies) {
    final providers = dependencies?.providers ?? _defaultProviders;
    return providers.read(providers.apiClient);
  }

  static ConsultationRepository _consultations(
    LifeNestRouteDependencies? dependencies,
  ) {
    return ConsultationRepository(_apiClient(dependencies));
  }

  static ConsultationVideoRepository _consultationVideo(
    LifeNestRouteDependencies? dependencies,
  ) {
    return ConsultationVideoRepository(_apiClient(dependencies));
  }

  static ConsultationAttachmentRepository _consultationAttachments(
    LifeNestRouteDependencies? dependencies,
  ) {
    return ConsultationAttachmentRepository(_apiClient(dependencies));
  }

  static AnalyticsRepository? _analytics(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.analyticsRepository);
  }

  static SearchRepository? _search(LifeNestRouteDependencies? dependencies) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.searchRepository);
  }

  static CreatorSchedulingRepository? _creatorScheduling(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.creatorSchedulingRepository);
  }

  static FacilityDirectoryRepository _facilities(
    LifeNestRouteDependencies? dependencies,
  ) {
    return FacilityDirectoryRepository(_apiClient(dependencies));
  }

  static ContentDetailRepository _contentDetail(
    LifeNestRouteDependencies? dependencies,
  ) {
    return ContentDetailRepository(_apiClient(dependencies));
  }

  static CrisisSupportRepository _crisis(
    LifeNestRouteDependencies? dependencies,
  ) {
    return CrisisSupportRepository(client: _apiClient(dependencies));
  }

  static ModerationCaseRepository _moderationCases(
    LifeNestRouteDependencies? dependencies,
  ) {
    return ModerationCaseRepository(_apiClient(dependencies));
  }

  static VerificationAppealRepository _verificationAppeals(
    LifeNestRouteDependencies? dependencies,
  ) {
    return VerificationAppealRepository(_apiClient(dependencies));
  }

  static String demoLocationFor(LifeNestUiRoute route) {
    return LifeNestRoutePreviewLocations.demoLocationFor(route);
  }

  static NestReelRepository? _nestReels(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.nestReelRepository);
  }

  static NextGenRepository _nextGen(LifeNestRouteDependencies? dependencies) {
    final repository = dependencies?.nextGenRepository;
    if (repository != null) {
      return repository;
    }
    final providers = dependencies?.providers ?? _defaultProviders;
    return NextGenRepository(providers.read(providers.apiClient));
  }

  static LifeNestAuthRepository _auth(LifeNestRouteDependencies? dependencies) {
    final providers = dependencies?.providers ?? _defaultProviders;
    return providers.read(providers.authRepository);
  }

  static LifeNestAuthSessionStore _authSession(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers ?? _defaultProviders;
    return providers.read(providers.authSessionStore);
  }

  static LifeNestAuthSessionController? _authSessionController(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.authSessionController);
  }

  static bool _isPublicRoute(String normalizedPath) {
    return _publicRoutePaths.contains(normalizedPath);
  }

  static bool _hasLiveSession(LifeNestRouteDependencies? dependencies) {
    if (dependencies?.startSignedIn == true) {
      return true;
    }
    if (_signedInAccountId(dependencies) != null) {
      return true;
    }
    return _authSessionController(dependencies)?.hasSession == true;
  }

  static bool _routeSignedIn(LifeNestRouteDependencies? dependencies) {
    return _signedInAccountId(dependencies) != null ||
        dependencies?.startSignedIn == true;
  }

  static MemberProfileRepository _memberProfiles(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers ?? _defaultProviders;
    return providers.read(providers.memberProfileRepository);
  }

  static ProfileStorageRepository _profileStorage(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers ?? _defaultProviders;
    return providers.read(providers.profileStorageRepository);
  }

  static MemberReportRepository _memberReports(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers ?? _defaultProviders;
    return providers.read(providers.memberReportRepository);
  }

  static MemberVerificationRepository _memberVerification(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers ?? _defaultProviders;
    return providers.read(providers.memberVerificationRepository);
  }

  static String? _signedInAccountId(LifeNestRouteDependencies? dependencies) {
    final fromRoute = _realAccountId(dependencies?.notificationUserId);
    if (fromRoute != null) {
      return fromRoute;
    }

    final controller = _authSessionController(dependencies);
    final fromController = _realAccountId(controller?.currentUserId);
    if (fromController != null) {
      return fromController;
    }

    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return _realAccountId(
      _cachedSessionUserId(providers.read(providers.authSessionStore)),
    );
  }

  static String? _realAccountId(String? raw) {
    final accountId = raw?.trim() ?? '';
    if (accountId.isEmpty || _rejectedAccountIds.contains(accountId)) {
      return null;
    }
    return accountId;
  }

  static String? _cachedSessionUserId(LifeNestAuthSessionStore store) {
    if (store is MemoryLifeNestAuthSessionStore) {
      return store.current?.user.id;
    }
    if (store is SecureLifeNestAuthSessionStore) {
      return store.current?.user.id;
    }
    return null;
  }

  static LiveRoomRepository? _liveRooms(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.liveRoomRepository);
  }

  static SupportGroupRepository? _supportGroups(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.supportGroupRepository);
  }

  static ReplayRepository? _replays(LifeNestRouteDependencies? dependencies) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.replayRepository);
  }

  static HealthVaultRepository? _healthVault(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.healthVaultRepository);
  }

  static StorefrontCartRepository? _storefrontCarts(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers ?? _defaultProviders;
    return StorefrontCartRepository(providers.read(providers.apiClient));
  }

  static PaymentIntentRepository _payments(
    LifeNestRouteDependencies? dependencies,
  ) {
    return PaymentIntentRepository(_apiClient(dependencies));
  }

  static WalletRepository? _wallet(LifeNestRouteDependencies? dependencies) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.walletRepository);
  }

  static VivelyRepository? _vively(LifeNestRouteDependencies? dependencies) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.vivelyRepository);
  }

  static CreatorUploadModerationRepository? _creatorUploadModeration(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.creatorUploadModerationRepository);
  }

  static DistrictHomeRepository? _thrivemen(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.thrivemenHomeRepository);
  }

  static DistrictHomeRepository? _fitCircle(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.fitCircleHomeRepository);
  }

  static AwarenessRepository? _awareness(
    LifeNestRouteDependencies? dependencies,
  ) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return providers.read(providers.awarenessRepository);
  }

  static AppreciationSubmissionAdapter? _appreciationAdapter(
    LifeNestRouteDependencies? dependencies, {
    String? roomId,
  }) {
    final providers = dependencies?.providers;
    if (providers == null) {
      return null;
    }
    return DurableAppreciationAdapter(
      apiClient: providers.read(providers.apiClient),
      recipientType: 'creator',
      contextType: 'live_room',
      contentType: 'live_room',
      contentId: roomId,
    );
  }

  static String _providerMarketplaceProfessionalId(
    String routeName,
    LifeNestRouteDependencies? dependencies,
  ) {
    final uri = Uri.tryParse(routeName);
    final queryId =
        uri?.queryParameters['professionalId'] ??
        uri?.queryParameters['providerId'] ??
        uri?.queryParameters['id'];

    final trimmedQueryId = queryId?.trim();
    if (trimmedQueryId != null &&
        trimmedQueryId.isNotEmpty &&
        trimmedQueryId != 'professional:demo') {
      return trimmedQueryId;
    }

    final configured =
        dependencies?.healthcareProviderProfessionalId.trim() ?? '';
    if (configured.isEmpty || configured == 'professional:demo') {
      return '';
    }
    return configured;
  }

  static String? _queryParameter(String? location, String name) {
    if (location == null || location.trim().isEmpty) {
      return null;
    }

    final value = Uri.tryParse(location)?.queryParameters[name]?.trim();
    if (value == null || value.isEmpty) {
      return null;
    }
    return value;
  }

  static String? _parameter(
    LifeNestUiRoute route,
    String? location,
    String name,
  ) {
    final fromPath = _routeParameter(route.path, location, name);
    if (fromPath != null) {
      return fromPath;
    }

    for (final alias in route.aliases) {
      final fromAlias = _routeParameter(alias, location, name);
      if (fromAlias != null) {
        return fromAlias;
      }
    }

    return null;
  }

  static String? _routeParameter(
    String pattern,
    String? location,
    String name,
  ) {
    if (location == null || location.trim().isEmpty) {
      return null;
    }

    final patternSegments = _routeSegments(
      LifeNestUiRouteRegistry.normalizeLocation(pattern),
    );
    final locationSegments = _routeSegments(
      LifeNestUiRouteRegistry.normalizeLocation(location),
    );
    if (patternSegments.length != locationSegments.length) {
      return null;
    }

    for (var index = 0; index < patternSegments.length; index += 1) {
      final patternSegment = patternSegments[index];
      if (patternSegment == ':$name') {
        final decoded = Uri.decodeComponent(locationSegments[index]).trim();
        return decoded.isEmpty ? null : decoded;
      }
    }

    return null;
  }

  static List<String> _routeSegments(String location) {
    return location
        .split('/')
        .where((segment) => segment.isNotEmpty)
        .toList(growable: false);
  }
}

class LifeNestRouteDependencies {
  const LifeNestRouteDependencies({
    LifeNestProviders? providers,
    MarketplaceDiscoveryRepository? marketplaceDiscoveryRepository,
    NotificationsRepository? notificationsRepository,
    ReportInterpretationRepository? reportInterpretationRepository,
    MedicalProviderDiscoveryRepository? medicalProviderDiscoveryRepository,
    HealthcareProviderMarketplaceRepository?
    healthcareProviderMarketplaceRepository,
    ProfessionalReviewTriageRepository? professionalReviewTriageRepository,
    ProtectedTransactionsRepository? protectedTransactionsRepository,
    HospitalReviewQueueRepository? hospitalReviewQueueRepository,
    MessagesRepository? messagesRepository,
    this.notificationUserId = '',
    this.healthcareProviderProfessionalId = '',
    this.startSignedIn = false,
    this.nextGenRepository,
  }) : _providers = providers,
       _marketplaceDiscoveryRepository = marketplaceDiscoveryRepository,
       _notificationsRepository = notificationsRepository,
       _reportInterpretationRepository = reportInterpretationRepository,
       _medicalProviderDiscoveryRepository = medicalProviderDiscoveryRepository,
       _healthcareProviderMarketplaceRepository =
           healthcareProviderMarketplaceRepository,
       _professionalReviewTriageRepository = professionalReviewTriageRepository,
       _protectedTransactionsRepository = protectedTransactionsRepository,
       _hospitalReviewQueueRepository = hospitalReviewQueueRepository,
       _messagesRepository = messagesRepository;

  factory LifeNestRouteDependencies.fromProviders(
    LifeNestProviders providers, {
    String notificationUserId = '',
    bool startSignedIn = false,
  }) {
    return LifeNestRouteDependencies(
      providers: providers,
      notificationUserId: notificationUserId,
      startSignedIn: startSignedIn,
    );
  }

  final LifeNestProviders? _providers;
  final MarketplaceDiscoveryRepository? _marketplaceDiscoveryRepository;
  final NotificationsRepository? _notificationsRepository;
  final ReportInterpretationRepository? _reportInterpretationRepository;
  final MedicalProviderDiscoveryRepository? _medicalProviderDiscoveryRepository;
  final HealthcareProviderMarketplaceRepository?
  _healthcareProviderMarketplaceRepository;
  final ProfessionalReviewTriageRepository? _professionalReviewTriageRepository;
  final ProtectedTransactionsRepository? _protectedTransactionsRepository;
  final HospitalReviewQueueRepository? _hospitalReviewQueueRepository;
  final MessagesRepository? _messagesRepository;
  final String notificationUserId;
  final String healthcareProviderProfessionalId;
  final bool startSignedIn;
  final NextGenRepository? nextGenRepository;

  LifeNestProviders? get providers => _providers;

  MarketplaceDiscoveryRepository? get marketplaceDiscoveryRepository {
    final repository = _marketplaceDiscoveryRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.marketplaceDiscoveryRepository);
  }

  NotificationsRepository? get notificationsRepository {
    final repository = _notificationsRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.notificationsRepository);
  }

  MedicalProviderDiscoveryRepository? get medicalProviderDiscoveryRepository {
    final repository = _medicalProviderDiscoveryRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.medicalProviderDiscoveryRepository);
  }

  HealthcareProviderMarketplaceRepository?
  get healthcareProviderMarketplaceRepository {
    final repository = _healthcareProviderMarketplaceRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.healthcareProviderMarketplaceRepository);
  }

  ReportInterpretationRepository? get reportInterpretationRepository {
    final repository = _reportInterpretationRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.reportInterpretationRepository);
  }

  ProfessionalReviewTriageRepository? get professionalReviewTriageRepository {
    final repository = _professionalReviewTriageRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.professionalReviewTriageRepository);
  }

  MessagesRepository? get messagesRepository {
    final repository = _messagesRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.messagesRepository);
  }

  ProtectedTransactionsRepository? get protectedTransactionsRepository {
    final repository = _protectedTransactionsRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.protectedTransactionsRepository);
  }

  HospitalReviewQueueRepository? get hospitalReviewQueueRepository {
    final repository = _hospitalReviewQueueRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.hospitalReviewQueueRepository);
  }

  static LifeNestRouteDependencies? fromArguments(Object? arguments) {
    return switch (arguments) {
      LifeNestRouteDependencies dependencies => dependencies,
      LifeNestProviders providers => LifeNestRouteDependencies.fromProviders(
        providers,
      ),
      MarketplaceDiscoveryRepository repository => LifeNestRouteDependencies(
        marketplaceDiscoveryRepository: repository,
      ),
      NotificationsRepository repository => LifeNestRouteDependencies(
        notificationsRepository: repository,
      ),
      ReportInterpretationRepository repository => LifeNestRouteDependencies(
        reportInterpretationRepository: repository,
      ),
      MedicalProviderDiscoveryRepository repository =>
        LifeNestRouteDependencies(
          medicalProviderDiscoveryRepository: repository,
        ),
      HealthcareProviderMarketplaceRepository repository =>
        LifeNestRouteDependencies(
          healthcareProviderMarketplaceRepository: repository,
        ),
      ProfessionalReviewTriageRepository repository =>
        LifeNestRouteDependencies(
          professionalReviewTriageRepository: repository,
        ),
      ProtectedTransactionsRepository repository => LifeNestRouteDependencies(
        protectedTransactionsRepository: repository,
      ),
      HospitalReviewQueueRepository repository => LifeNestRouteDependencies(
        hospitalReviewQueueRepository: repository,
      ),
      MessagesRepository repository => LifeNestRouteDependencies(
        messagesRepository: repository,
      ),
      _ => null,
    };
  }
}

class LifeNestRoutedSurfaceFrame extends StatelessWidget {
  final LifeNestUiRoute route;
  final Widget child;

  const LifeNestRoutedSurfaceFrame({
    super.key,
    required this.route,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(route.screenName),
        actions: [
          IconButton(
            tooltip: 'Screen map',
            onPressed: () {
              Navigator.of(
                context,
              ).pushNamed(LifeNestRouteDispatcher.routeCatalogPath);
            },
            icon: const Icon(Icons.map_outlined),
          ),
        ],
      ),
      body: child,
    );
  }
}

class LifeNestRouteCatalogScreen extends StatelessWidget {
  const LifeNestRouteCatalogScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('LifeNest Screen Map'),
        actions: [
          IconButton(
            tooltip: 'Home',
            onPressed: () {
              Navigator.of(context).pushNamedAndRemoveUntil('/', (_) => false);
            },
            icon: const Icon(Icons.home_outlined),
          ),
        ],
      ),
      body: const SafeArea(child: LifeNestRouteCatalog()),
    );
  }
}

class LifeNestRouteCatalog extends StatelessWidget {
  const LifeNestRouteCatalog({super.key});

  @override
  Widget build(BuildContext context) {
    final groupedRoutes = <String, List<LifeNestUiRoute>>{};
    for (final route in LifeNestUiRouteRegistry.routes) {
      groupedRoutes
          .putIfAbsent(route.wave, () => <LifeNestUiRoute>[])
          .add(route);
    }

    return ListView(
      key: const ValueKey('lifenest-route-catalog-scroll'),
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 112),
      children: [
        const _CatalogHeader(),
        const SizedBox(height: 18),
        for (final entry in groupedRoutes.entries) ...[
          _CatalogWaveSection(wave: entry.key, routes: entry.value),
          const SizedBox(height: 18),
        ],
      ],
    );
  }
}

class _CatalogHeader extends StatelessWidget {
  const _CatalogHeader();

  @override
  Widget build(BuildContext context) {
    final summary = LifeNestRouteDispatcher.dispatchSummary;

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFFFBEB),
      borderColor: const Color(0xFFF59E0B).withValues(alpha: 0.34),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.route_outlined, color: Color(0xFFB45309)),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  '${summary.totalRoutes}-screen navigable prototype',
                  style: Theme.of(
                    context,
                  ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            'Every registered LifeNest screen can be opened. Dispatcher evidence: ${summary.scaffoldedRoutes} scaffolded routes open concrete shells; planned previews and review-gated placeholders are cleared (${summary.plannedPreviewRoutes} / ${summary.reviewGatedPlaceholderRoutes}).',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              LifeNestStatusBadge(
                label: '${summary.totalRoutes} registered',
                icon: Icons.route_outlined,
                color: const Color(0xFFB45309),
              ),
              LifeNestStatusBadge(
                label: '${summary.scaffoldedRoutes} scaffolded',
                icon: Icons.check_circle_outline_rounded,
                color: const Color(0xFF0F766E),
              ),
              LifeNestStatusBadge(
                label: '${summary.plannedPreviewRoutes} planned previews',
                icon: Icons.pending_actions_outlined,
                color: const Color(0xFF1A5F7A),
              ),
              LifeNestStatusBadge(
                label: '${summary.reviewGatedPlaceholderRoutes} review-gated',
                icon: Icons.lock_outline_rounded,
                color: const Color(0xFFB45309),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              LifeNestButton(
                label: 'Home shell',
                icon: Icons.home_outlined,
                onPressed: () {
                  Navigator.of(context).pushNamed('/');
                },
              ),
              LifeNestButton(
                label: 'Global search',
                icon: Icons.search_rounded,
                tone: LifeNestButtonTone.quiet,
                onPressed: () {
                  Navigator.of(context).pushNamed('/search');
                },
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _CatalogWaveSection extends StatelessWidget {
  final String wave;
  final List<LifeNestUiRoute> routes;

  const _CatalogWaveSection({required this.wave, required this.routes});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          wave,
          style: Theme.of(
            context,
          ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w900),
        ),
        const SizedBox(height: 10),
        for (final route in routes) ...[
          _RouteCatalogCard(route: route),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class _RouteCatalogCard extends StatelessWidget {
  final LifeNestUiRoute route;

  const _RouteCatalogCard({required this.route});

  @override
  Widget build(BuildContext context) {
    final statusColor = _statusColor(route);

    return LifeNestSurfaceCard(
      key: ValueKey('route-card-${route.screenId}'),
      onTap: () {
        Navigator.of(
          context,
        ).pushNamed(LifeNestRouteDispatcher.demoLocationFor(route));
      },
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: statusColor.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(_statusIcon(route), color: statusColor),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${route.screenId} - ${route.screenName}',
                  style: Theme.of(
                    context,
                  ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 4),
                Text(
                  LifeNestRouteDispatcher.demoLocationFor(route),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    LifeNestStatusBadge(
                      label: _statusLabel(route),
                      icon: _statusIcon(route),
                      color: statusColor,
                    ),
                    if (route.reviewGates.isNotEmpty)
                      LifeNestStatusBadge(
                        label: 'Review gate',
                        icon: Icons.lock_outline_rounded,
                        color: const Color(0xFFB45309),
                      ),
                    if (route.canonicalTerms.isNotEmpty)
                      LifeNestStatusBadge(
                        label: route.canonicalTerms
                            .map((term) => term.label)
                            .join(' / '),
                        icon: Icons.rule_outlined,
                        color: const Color(0xFF0F766E),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          const Icon(Icons.chevron_right_rounded),
        ],
      ),
    );
  }
}

class _VivelyRoutedHome extends StatelessWidget {
  const _VivelyRoutedHome({this.repository});

  final VivelyRepository? repository;

  @override
  Widget build(BuildContext context) {
    return VivelyHomeScreen(
      repository: repository,
      onOpenCollection: (_) => Navigator.of(context).pushNamed('/search'),
      onJoinCircle: (circle) => Navigator.of(
        context,
      ).pushNamed(circle.isLive ? '/live' : '/support/groups'),
      onOpenGuide: (_) => Navigator.of(context).pushNamed('/search'),
      onLogCheckIn: () => Navigator.of(context).pushNamed('/health-vault'),
    );
  }
}

class _LiveRoomTipRoute extends StatelessWidget {
  const _LiveRoomTipRoute({required this.roomId, this.adapter});

  final String roomId;
  final AppreciationSubmissionAdapter? adapter;

  @override
  Widget build(BuildContext context) {
    final trimmed = roomId.trim();
    if (trimmed.isEmpty) {
      return const Scaffold(
        backgroundColor: Color(0xFFF6F4F0),
        body: LifeNestStatusMessage(
          title: 'Appreciation unavailable',
          body: 'This appreciation route needs a live room id.',
        ),
      );
    }

    return Scaffold(
      backgroundColor: const Color(0xFFF6F4F0),
      appBar: AppBar(
        title: const Text('Appreciate'),
        backgroundColor: const Color(0xFFF6F4F0),
        foregroundColor: const Color(0xFF18181B),
        elevation: 0,
      ),
      body: TipSheet(
        adapter: adapter,
        recipientId: trimmed,
        recipientLabel: 'this live room',
        source: 'live_room',
      ),
    );
  }
}

String _statusLabel(LifeNestUiRoute route) {
  return switch (route.effectiveStatus) {
    LifeNestUiRouteStatus.scaffolded => 'Scaffolded',
    LifeNestUiRouteStatus.sourceOnlyPlanned => 'Source-only planned',
    LifeNestUiRouteStatus.reviewGatedPlaceholder => 'Review-gated',
  };
}

IconData _statusIcon(LifeNestUiRoute route) {
  return switch (route.effectiveStatus) {
    LifeNestUiRouteStatus.scaffolded => Icons.check_circle_outline_rounded,
    LifeNestUiRouteStatus.sourceOnlyPlanned => Icons.pending_actions_outlined,
    LifeNestUiRouteStatus.reviewGatedPlaceholder => Icons.lock_outline_rounded,
  };
}

Color _statusColor(LifeNestUiRoute route) {
  return switch (route.effectiveStatus) {
    LifeNestUiRouteStatus.scaffolded => const Color(0xFF0F766E),
    LifeNestUiRouteStatus.sourceOnlyPlanned => const Color(0xFF1A5F7A),
    LifeNestUiRouteStatus.reviewGatedPlaceholder => const Color(0xFFB45309),
  };
}
