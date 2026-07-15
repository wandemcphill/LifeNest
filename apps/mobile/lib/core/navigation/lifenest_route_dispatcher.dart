import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../features/admin/data/admin_economy_repository.dart';
import '../../features/admin/screens/admin_economy_screen.dart';
import '../../features/awareness/ui/awareness_blood_shell.dart';
import '../../features/auth/auth.dart';
import '../../features/consultations/consultations.dart';
import '../../features/consultations/screens/consultation_room_screen.dart';
import '../../features/discovery/data/marketplace_discovery_repository.dart';
import '../../features/discovery/screens/discovery_highlights_screen.dart';
import '../../features/discovery/screens/topic_detail_screen.dart';
import '../../features/feed/data/feed_repository.dart';
import '../../features/feed/ui/for_you_feed_screen.dart';
import '../../features/feed/ui/following_feed_screen.dart';
import '../../features/health_ai/health_ai.dart';
import '../../features/home/ui/home_feed_shell.dart';
import '../../features/creator_studio/screens/creator_content_manager_screen.dart';
import '../../features/creator_studio/screens/creator_scheduling_screen.dart';
import '../../features/creator_studio/screens/creator_studio_screen.dart';
import '../../features/health_vault/health_vault.dart';
import '../../features/hospitals/screens/facility_profile_screen.dart';
import '../../features/hospitals/screens/hospital_directory_screen.dart';
import '../../features/live/data/live_room_repository.dart';
import '../../features/live/data/replay_repository.dart';
import '../../features/live/data/support_group_repository.dart';
import '../../features/creator_studio/data/creator_content_repository.dart';
import '../../features/hospitals/data/hospital_facility_repository.dart';
import '../../features/moderation/data/moderation_repository.dart';
import '../../features/live/screens/anonymous_support_thread_screen.dart';
import '../../features/live/screens/live_reconnect_screen.dart';
import '../../features/live/screens/live_room_host_screen.dart';
import '../../features/live/screens/request_to_speak_screen.dart';
import '../../features/live/screens/replay_detail_screen.dart';
import '../../features/live/screens/support_group_detail_screen.dart';
import '../../features/live/screens/support_group_live_session_screen.dart';
import '../../features/moderation/screens/moderation_case_detail_screen.dart';
import '../../features/moderation/screens/moderator_queue_screen.dart';
import '../../features/moderation/screens/report_content_screen.dart';
import '../../features/onboarding/screens/district_picker_screen.dart';
import '../../features/medical/medical.dart';
import '../../features/route_depth/screens/route_depth_screen.dart';
import '../../features/splash/splash_screen.dart';
import '../../features/notifications/data/notifications_repository.dart';
import '../../features/notifications/notification_screen.dart';
import '../../features/payments/data/payment_repository.dart';
import '../../features/payments/ui/add_money_screen.dart';
import '../../features/payments/ui/payment_provider_choice_screen.dart';
import '../../features/payments/ui/payment_status_screen.dart';
import '../../features/profile/data/user_profile_repository.dart';
import '../../features/profile/profile_screen.dart';
import '../../features/profile/ui/profile_setup_screen.dart';
import '../../features/protected_transactions/protected_transactions.dart';
import '../../features/route_previews/route_previews.dart';
import '../../features/search/ui/global_search_shell.dart';
import '../../features/cart/ui/cart_screen.dart';
import '../../features/chat/screens/chat_screen.dart';
import '../../features/settings/settings.dart';
import '../../features/storefronts/data/storefront_repository.dart';
import '../../features/storefronts/screens/order_status_screen.dart';
import '../../features/storefronts/screens/product_detail_screen.dart';
import '../../features/storefronts/storefront_screen.dart';
import '../../features/subscriptions/data/subscription_repository.dart';
import '../../features/wallet/data/wallet_repository.dart';
import '../../features/wallet/wallet_screen.dart';
import '../../features/wallet/screens/appreciation_history_screen.dart';
import '../../features/wallet/screens/payout_review_status_screen.dart';
import '../../features/wallet/screens/transaction_detail_screen.dart';
import '../../features/wallet/screens/withdraw_screen.dart';
import '../../features/wave3/ui/community_learning_shells.dart';
import '../../features/wave5/ui/healthcare_shells.dart';
import '../../features/verification/screens/verification_screen.dart';
import '../../navigation/app_shell.dart';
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

  static const _concreteSurfaceScreenIds = <String>{
    LifeNestUiRouteRegistry.rootShellScreenId,
    LifeNestUiRouteRegistry.searchOverlayScreenId,
    'S001',
    'S002',
    'S003',
    'S004',
    'S005',
    'S006',
    'S011',
    'S007',
    'S008',
    'S013',
    'S016',
    'S023',
    'S024',
    'S030',
    'S032',
    'S014',
    'S015',
    'S019',
    'S021',
    'S017',
    'S018',
    'S020',
    'S022',
    'S025',
    'S027',
    'S028',
    'S029',
    'S031',
    'S033',
    'S034',
    'S035',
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
    'S051',
    'S052',
    'S053',
    'S054',
    'S055',
    'S036',
    'S037',
    'S056',
    'S057',
    'S058',
    'S059',
    'S060',
    'S061',
    'S062',
    'S063',
    'S064',
    'S065',
    'S066',
    'S067',
    'S068',
    'S069',
    'S070',
    'S071',
    'S072',
    'S073',
    'S080',
    'S086',
    'S074',
    'S075',
    'S076',
    'S077',
    'S081',
    'S082',
    'S083',
    'S084',
    'S085',
    'S079',
    'S078',
  };

  static const _launchConcreteSurfaceScreenIds = <String>{
    'S001',
  };

  static const _profileConcreteSurfaceScreenIds = <String>{
    'S007',
  };

  static const _authConcreteSurfaceScreenIds = <String>{
    'S002',
    'S003',
    'S004',
    'S005',
    'S006',
  };

  static const _discoveryConcreteSurfaceScreenIds = <String>{
    'S014',
    'S015',
    'S016',
    'S023',
    'S024',
    'S026',
  };

  static const _walletConcreteSurfaceScreenIds = <String>{
    'S046',
    'S047',
    'S048',
    'S049',
    'S050',
    'S053',
  };

  static const _liveSupportConcreteSurfaceScreenIds = <String>{
    'S029',
    'S030',
    'S032',
    'S034',
    'S035',
    'S036',
    'S037',
    'S039',
    'S040',
    'S041',
  };

  static const _commerceConcreteSurfaceScreenIds = <String>{
    'S043',
    'S044',
    'S057',
    'S058',
    'S059',
  };

  // Screens that render their own Scaffold/AppBar and so must not be
  // double-wrapped in LifeNestRoutedSurfaceFrame by buildRoute() below:
  // Add Money, Payment Provider Choice, Payment Status, Transaction Detail,
  // Appreciation History, Payout Review Status, Cart, Checkout, Verification
  // (submit/appeal), Direct Messages, For You / Following feeds, storefront
  // Product Detail / Order Status, Live Room Host, Support Group Detail,
  // Replay Detail/Processing/Locked.
  static const _selfScaffoldedScreenIds = <String>{
    'S001',
    'S007',
    'S008',
    'S014',
    'S015',
    'S016',
    'S024',
    'S030',
    'S032',
    'S074',
    'S029',
    'S034',
    'S035',
    'S036',
    'S037',
    'S039',
    'S040',
    'S041',
    'S043',
    'S044',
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
    'S068',
    'S069',
    'S070',
    'S072',
    'S073',
    'S080',
  };

  static const _policyReviewConcreteSurfaceScreenIds = <String>{
    'S008',
    'S019',
    'S021',
    'S056',
    'S069',
    'S070',
    'S072',
    'S073',
  };

  static const _clinicalReviewConcreteSurfaceScreenIds = <String>{
    'S068',
  };

  static const _settingsConcreteSurfaceScreenIds = <String>{
    'S078',
  };

  static const _messagesConcreteSurfaceScreenIds = <String>{
    'S080',
  };

  static const _adminConcreteSurfaceScreenIds = <String>{
    'S074',
  };

  const LifeNestRouteDispatcher._();

  static LifeNestRouteDispatchSummary get dispatchSummary =>
      LifeNestRouteDispatchSummary.fromRoutes(LifeNestUiRouteRegistry.routes);

  static Route<dynamic> Function(RouteSettings) onGenerateRouteWithProviders(
    LifeNestProviders providers, {
    String? notificationUserId,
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
    if (routesToPreview(resolution)) {
      return LifeNestRoutePreviewScreen(
        resolution: resolution,
        routeCatalogPath: routeCatalogPath,
      );
    }

    if (route.screenId == LifeNestUiRouteRegistry.rootShellScreenId) {
      return AppShell(
        providers: dependencies?.providers,
        notificationUserId: dependencies?.notificationUserId ?? 'demo-user',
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

    if (route.screenId == LifeNestUiRouteRegistry.searchOverlayScreenId ||
        _selfScaffoldedScreenIds.contains(route.screenId)) {
      // These provide their own Scaffold/AppBar; don't double-wrap them.
      return surface;
    }

    return LifeNestRoutedSurfaceFrame(route: route, child: surface);
  }

  static bool routesToPreview(LifeNestRouteResolution resolution) {
    if (resolution.isFallback) {
      return true;
    }

    final route = resolution.route;
    if (route.effectiveStatus != LifeNestUiRouteStatus.scaffolded) {
      return !(
        _launchConcreteSurfaceScreenIds.contains(route.screenId) ||
        _profileConcreteSurfaceScreenIds.contains(route.screenId) ||
        _authConcreteSurfaceScreenIds.contains(route.screenId) ||
        _discoveryConcreteSurfaceScreenIds.contains(route.screenId) ||
        _walletConcreteSurfaceScreenIds.contains(route.screenId) ||
        _liveSupportConcreteSurfaceScreenIds.contains(route.screenId) ||
        _commerceConcreteSurfaceScreenIds.contains(route.screenId) ||
        _policyReviewConcreteSurfaceScreenIds.contains(route.screenId) ||
        _clinicalReviewConcreteSurfaceScreenIds.contains(route.screenId) ||
        _settingsConcreteSurfaceScreenIds.contains(route.screenId) ||
        _messagesConcreteSurfaceScreenIds.contains(route.screenId) ||
        _adminConcreteSurfaceScreenIds.contains(route.screenId)
      );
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
        repository: dependencies?.marketplaceDiscoveryRepository,
      ),
      'S011' => NotificationScreen(
        repository: dependencies?.notificationsRepository,
        userId: dependencies?.notificationUserId,
      ),
      'S013' => const HomeFeedShell(activeDistrict: DistrictRegistry.vively),
      'S002' => LifeNestAuthFlowScreen(
        mode: LifeNestAuthFlowMode.welcome,
        controller:
            dependencies?.authSessionController ??
            _defaultRouteDependencies.authSessionController!,
      ),
      'S003' => LifeNestAuthFlowScreen(
        mode: LifeNestAuthFlowMode.signIn,
        controller:
            dependencies?.authSessionController ??
            _defaultRouteDependencies.authSessionController!,
      ),
      'S004' => LifeNestAuthFlowScreen(
        mode: LifeNestAuthFlowMode.createAccount,
        controller:
            dependencies?.authSessionController ??
            _defaultRouteDependencies.authSessionController!,
      ),
      'S005' => LifeNestAuthFlowScreen(
        mode: LifeNestAuthFlowMode.verifyContact,
        controller:
            dependencies?.authSessionController ??
            _defaultRouteDependencies.authSessionController!,
      ),
      'S006' => LifeNestAuthFlowScreen(
        mode: LifeNestAuthFlowMode.passwordRecovery,
        controller:
            dependencies?.authSessionController ??
            _defaultRouteDependencies.authSessionController!,
      ),
      'S001' => Builder(
        builder: (context) => LifeNestSplashScreen(
          onComplete: () =>
              Navigator.of(context).pushReplacementNamed('/home'),
        ),
      ),
      'S007' => ProfileSetupScreen(
        repository:
            dependencies?.userProfileRepository ??
            _defaultRouteDependencies.userProfileRepository!,
        userId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S008' => DistrictPickerScreen(
        repository:
            dependencies?.userProfileRepository ??
            _defaultRouteDependencies.userProfileRepository!,
        userId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S014' => ForYouFeedScreen(
        repository:
            dependencies?.feedRepository ??
            _defaultRouteDependencies.feedRepository!,
        userId: dependencies?.notificationUserId,
      ),
      'S015' => FollowingFeedScreen(
        repository:
            dependencies?.subscriptionRepository ??
            _defaultRouteDependencies.subscriptionRepository!,
      ),
      'S023' => HomeFeedShell(
        activeDistrict: DistrictRegistry.byId(
          _routeParameter(route.path, routeLocation, 'districtId') ?? '',
        ),
      ),
      'S016' => DiscoveryHighlightsScreen(
        repository:
            dependencies?.marketplaceDiscoveryRepository ??
            _defaultRouteDependencies.marketplaceDiscoveryRepository!,
      ),
      'S024' => TopicDetailScreen(
        repository:
            dependencies?.marketplaceDiscoveryRepository ??
            _defaultRouteDependencies.marketplaceDiscoveryRepository!,
        topicId: _routeParameter(route.path, routeLocation, 'topicId') ?? '',
      ),
      'S026' => LifeNestRouteDepthScreen(
        mode: LifeNestRouteDepthMode.discovery,
        route: route,
        routeLocation: routeLocation,
      ),
      'S046' => AddMoneyScreen(
        repository:
            dependencies?.paymentRepository ??
            _defaultRouteDependencies.paymentRepository!,
      ),
      'S047' => PaymentProviderChoiceScreen(
        repository:
            dependencies?.paymentRepository ??
            _defaultRouteDependencies.paymentRepository!,
      ),
      'S048' => PaymentStatusScreen(
        repository:
            dependencies?.paymentRepository ??
            _defaultRouteDependencies.paymentRepository!,
        paymentReference:
            _routeParameter(route.path, routeLocation, 'paymentId') ?? '',
      ),
      'S049' => TransactionDetailScreen(
        repository:
            dependencies?.walletRepository ??
            _defaultRouteDependencies.walletRepository!,
        accountId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
        transactionId:
            _routeParameter(route.path, routeLocation, 'transactionId') ?? '',
      ),
      'S050' => AppreciationHistoryScreen(
        repository:
            dependencies?.walletRepository ??
            _defaultRouteDependencies.walletRepository!,
        accountId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S053' => PayoutReviewStatusScreen(
        repository:
            dependencies?.walletRepository ??
            _defaultRouteDependencies.walletRepository!,
        payoutId:
            _routeParameter(route.path, routeLocation, 'payoutId') ?? '',
      ),
      'S029' => LiveRoomHostScreen(
        repository:
            dependencies?.liveRoomRepository ??
            _defaultRouteDependencies.liveRoomRepository!,
        roomId: _routeParameter(route.path, routeLocation, 'roomId') ?? '',
        hostUserId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S034' => SupportGroupDetailScreen(
        repository:
            dependencies?.supportGroupRepository ??
            _defaultRouteDependencies.supportGroupRepository!,
        groupId: _routeParameter(route.path, routeLocation, 'groupId') ?? '',
        currentUserId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S039' || 'S040' || 'S041' => ReplayDetailScreen(
        repository:
            dependencies?.replayRepository ??
            _defaultRouteDependencies.replayRepository!,
        replayId: _routeParameter(route.path, routeLocation, 'replayId') ?? '',
      ),
      'S036' => SupportGroupLiveSessionScreen(
        repository:
            dependencies?.supportGroupRepository ??
            _defaultRouteDependencies.supportGroupRepository!,
        groupId: _routeParameter(route.path, routeLocation, 'groupId') ?? '',
        currentUserId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S037' => ModeratorQueueScreen(
        repository:
            dependencies?.moderationRepository ??
            _defaultRouteDependencies.moderationRepository!,
      ),
      'S030' => RequestToSpeakScreen(
        repository:
            dependencies?.liveRoomRepository ??
            _defaultRouteDependencies.liveRoomRepository!,
        roomId: _routeParameter(route.path, routeLocation, 'roomId') ?? '',
        userId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S032' => LiveReconnectScreen(
        repository:
            dependencies?.liveRoomRepository ??
            _defaultRouteDependencies.liveRoomRepository!,
        userId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S035' => AnonymousSupportThreadScreen(
        repository:
            dependencies?.supportGroupRepository ??
            _defaultRouteDependencies.supportGroupRepository!,
        threadId: _routeParameter(route.path, routeLocation, 'threadId') ?? '',
        userId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S057' => const CartScreen(),
      'S058' => const CheckoutScreen(),
      'S059' => OrderStatusScreen(
        repository:
            dependencies?.storefrontRepository ??
            _defaultRouteDependencies.storefrontRepository!,
        orderId: _routeParameter(route.path, routeLocation, 'orderId') ?? '',
      ),
      'S043' => CreatorContentManagerScreen(
        repository:
            dependencies?.creatorContentRepository ??
            _defaultRouteDependencies.creatorContentRepository!,
      ),
      'S044' => CreatorSchedulingScreen(
        repository:
            dependencies?.creatorContentRepository ??
            _defaultRouteDependencies.creatorContentRepository!,
      ),
      'S074' => AdminEconomyScreen(
        repository:
            dependencies?.adminEconomyRepository ??
            _defaultRouteDependencies.adminEconomyRepository!,
      ),
      'S056' => ProductDetailScreen(
        repository:
            dependencies?.storefrontRepository ??
            _defaultRouteDependencies.storefrontRepository!,
        productId:
            _routeParameter(route.path, routeLocation, 'productId') ?? '',
      ),
      'S073' => ModerationCaseDetailScreen(
        repository:
            dependencies?.moderationRepository ??
            _defaultRouteDependencies.moderationRepository!,
        caseId: _routeParameter(route.path, routeLocation, 'caseId') ?? '',
      ),
      'S072' => ReportContentScreen(
        repository:
            dependencies?.moderationRepository ??
            _defaultRouteDependencies.moderationRepository!,
        request: ReportContentRequest.fromLocation(routeLocation),
      ),
      'S069' || 'S070' => const VerificationScreen(),
      'S068' => FacilityProfileScreen(
        repository:
            dependencies?.hospitalFacilityRepository ??
            _defaultRouteDependencies.hospitalFacilityRepository!,
        facilityId:
            _routeParameter(route.path, routeLocation, 'facilityId') ?? '',
      ),
      'S080' => const ChatScreen(),
      'S020' || 'S060' || 'S066' => const Wave5HealthcareShell(),
      'S017' ||
      'S018' ||
      'S019' ||
      'S021' ||
      'S022' => Wave3CommunityLearningShell.districtHomes(
        selectedDistrictToken: _districtTokenForRoute(route),
      ),
      'S061' => HealthcareProviderMarketplaceScreen(
        repository: dependencies?.healthcareProviderMarketplaceRepository,
        professionalId: _routeParameter(
              route.path,
              routeLocation,
              'professionalId',
            ) ??
            dependencies?.healthcareProviderProfessionalId ??
            'professional:demo',
      ),
      'S062' => LiveConsultationBookingScreen(
        consultationRepository:
            dependencies?.consultationBookingRepository ??
            _defaultRouteDependencies.consultationBookingRepository!,
        protectedTransactionsRepository:
            dependencies?.protectedTransactionsRepository ??
            _defaultRouteDependencies.protectedTransactionsRepository!,
      ),
      'S063' || 'S064' || 'S065' => ConsultationRoomScreen(
        consultationId: _routeParameter(
          route.path,
          routeLocation,
          'consultationId',
        ),
      ),
      'S086' => PrescriptionRoutingScreen(
        consultationId:
            _routeParameter(route.path, routeLocation, 'consultationId') ??
            'demo',
        repository:
            dependencies?.prescriptionRoutingRepository ??
            _defaultRouteDependencies.prescriptionRoutingRepository!,
      ),
      'S067' => HospitalDirectoryScreen(
        repository:
            dependencies?.hospitalFacilityRepository ??
            _defaultRouteDependencies.hospitalFacilityRepository,
      ),
      'S071' => ProfessionalReviewTriageScreen(
        query: ProfessionalReviewTriageQuery.fromLocation(
          routeLocation ?? professionalReviewTriageRoutePath,
        ),
        repository: dependencies?.professionalReviewTriageRepository,
      ),
      'S025' => const ProfileScreen(),
      'S042' => const CreatorStudioScreen(),
      'S045' => WalletScreen(
        repository: dependencies?.walletRepository,
        accountId: dependencies?.notificationUserId,
      ),
      'S051' || 'S052' => WithdrawScreen(
        repository:
            dependencies?.walletRepository ??
            _defaultRouteDependencies.walletRepository!,
        accountId:
            dependencies?.notificationUserId ??
            _defaultRouteDependencies.notificationUserId,
      ),
      'S054' || 'S055' => const StorefrontScreen(),
      'S075' || 'S076' => const _AnalyticsRouteShell(),
      'S027' || 'S028' || 'S031' => const Wave3CommunityLearningShell.rooms(),
      'S033' => const Wave3CommunityLearningShell.supportGroups(),
      'S038' => const Wave3CommunityLearningShell.rooms(),
      'S077' => LifeNestSettingsScreen(
        controller:
            dependencies?.authSessionController ??
            _defaultRouteDependencies.authSessionController!,
        mode: LifeNestSettingsMode.home,
        dataGovernanceRepository: dependencies?.dataGovernanceRepository,
      ),
      'S078' => LifeNestSettingsScreen(
        controller:
            dependencies?.authSessionController ??
            _defaultRouteDependencies.authSessionController!,
        mode: LifeNestSettingsMode.privacyConsent,
        dataGovernanceRepository: dependencies?.dataGovernanceRepository,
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
      'S079' => const GuardianAccessContractShell(),
      _ => null,
    };
  }

  static Widget? _standaloneSurfaceFor(
    String routeName,
    String normalizedRouteName, {
    LifeNestRouteDependencies? dependencies,
  }) {
    return switch (normalizedRouteName) {
      healthVaultPath => const HealthVaultShell(),
      awarenessPath ||
      awarenessBloodPath ||
      bloodNetworkPath => const AwarenessBloodShell(),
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

  static String demoLocationFor(LifeNestUiRoute route) {
    return LifeNestRoutePreviewLocations.demoLocationFor(route);
  }

  static String _districtTokenForRoute(LifeNestUiRoute route) {
    final path = route.path.toLowerCase();
    if (path.contains('thrivemen')) {
      return DistrictRegistry.thriveMen.token;
    }
    if (path.contains('fitcircle')) {
      return DistrictRegistry.fitCircle.token;
    }
    if (path.contains('herbalnest')) {
      return DistrictRegistry.herbalNest.token;
    }
    if (path.contains('medsphere')) {
      return DistrictRegistry.medSphere.token;
    }
    if (path.contains('nextgen')) {
      return DistrictRegistry.nextGen.token;
    }
    return DistrictRegistry.vively.token;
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
    if (trimmedQueryId != null && trimmedQueryId.isNotEmpty) {
      return trimmedQueryId;
    }

    return dependencies?.healthcareProviderProfessionalId ??
        'professional:demo';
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
    ConsultationBookingRepository? consultationBookingRepository,
    PrescriptionRoutingRepository? prescriptionRoutingRepository,
    ClinicalDataGovernanceRepository? dataGovernanceRepository,
    LifeNestAuthSessionController? authSessionController,
    WalletRepository? walletRepository,
    PaymentRepository? paymentRepository,
    FeedRepository? feedRepository,
    SubscriptionRepository? subscriptionRepository,
    StorefrontRepository? storefrontRepository,
    SupportGroupRepository? supportGroupRepository,
    LiveRoomRepository? liveRoomRepository,
    ReplayRepository? replayRepository,
    ModerationRepository? moderationRepository,
    CreatorContentRepository? creatorContentRepository,
    HospitalFacilityRepository? hospitalFacilityRepository,
    AdminEconomyRepository? adminEconomyRepository,
    UserProfileRepository? userProfileRepository,
    String? notificationUserId,
    this.healthcareProviderProfessionalId = 'professional:demo',
  }) : _providers = providers,
       _notificationUserIdOverride = notificationUserId,
       _marketplaceDiscoveryRepository = marketplaceDiscoveryRepository,
       _notificationsRepository = notificationsRepository,
       _reportInterpretationRepository = reportInterpretationRepository,
       _medicalProviderDiscoveryRepository = medicalProviderDiscoveryRepository,
       _healthcareProviderMarketplaceRepository =
            healthcareProviderMarketplaceRepository,
       _professionalReviewTriageRepository =
            professionalReviewTriageRepository,
       _protectedTransactionsRepository = protectedTransactionsRepository,
       _consultationBookingRepository = consultationBookingRepository,
       _prescriptionRoutingRepository = prescriptionRoutingRepository,
       _dataGovernanceRepository = dataGovernanceRepository,
       _authSessionController = authSessionController,
       _walletRepository = walletRepository,
       _paymentRepository = paymentRepository,
       _feedRepository = feedRepository,
       _subscriptionRepository = subscriptionRepository,
       _storefrontRepository = storefrontRepository,
       _supportGroupRepository = supportGroupRepository,
       _liveRoomRepository = liveRoomRepository,
       _replayRepository = replayRepository,
       _moderationRepository = moderationRepository,
       _creatorContentRepository = creatorContentRepository,
       _hospitalFacilityRepository = hospitalFacilityRepository,
       _adminEconomyRepository = adminEconomyRepository,
       _userProfileRepository = userProfileRepository;

  factory LifeNestRouteDependencies.fromProviders(
    LifeNestProviders providers, {
    String? notificationUserId,
  }) {
    return LifeNestRouteDependencies(
      providers: providers,
      notificationUserId: notificationUserId,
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
  final ConsultationBookingRepository? _consultationBookingRepository;
  final PrescriptionRoutingRepository? _prescriptionRoutingRepository;
  final ClinicalDataGovernanceRepository? _dataGovernanceRepository;
  final LifeNestAuthSessionController? _authSessionController;
  final WalletRepository? _walletRepository;
  final PaymentRepository? _paymentRepository;
  final FeedRepository? _feedRepository;
  final SubscriptionRepository? _subscriptionRepository;
  final StorefrontRepository? _storefrontRepository;
  final SupportGroupRepository? _supportGroupRepository;
  final LiveRoomRepository? _liveRoomRepository;
  final ReplayRepository? _replayRepository;
  final ModerationRepository? _moderationRepository;
  final CreatorContentRepository? _creatorContentRepository;
  final HospitalFacilityRepository? _hospitalFacilityRepository;
  final AdminEconomyRepository? _adminEconomyRepository;
  final UserProfileRepository? _userProfileRepository;
  final String? _notificationUserIdOverride;
  final String healthcareProviderProfessionalId;

  /// Prefers an explicit override, then the providers' live signed-in user
  /// (kept current by the startup gate), then a demo fallback for contexts
  /// with no session at all (e.g. previews, tests).
  String get notificationUserId =>
      _notificationUserIdOverride ?? _providers?.currentUserId ?? 'demo-user';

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

  ConsultationBookingRepository? get consultationBookingRepository {
    final repository = _consultationBookingRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.consultationBookingRepository);
  }

  PrescriptionRoutingRepository? get prescriptionRoutingRepository {
    final repository = _prescriptionRoutingRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.prescriptionRoutingRepository);
  }

  ClinicalDataGovernanceRepository? get dataGovernanceRepository {
    final repository = _dataGovernanceRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.dataGovernanceRepository);
  }

  LifeNestAuthSessionController? get authSessionController {
    final controller = _authSessionController;
    if (controller != null) {
      return controller;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.authSessionController);
  }

  WalletRepository? get walletRepository {
    final repository = _walletRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.walletRepository);
  }

  PaymentRepository? get paymentRepository {
    final repository = _paymentRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.paymentRepository);
  }

  FeedRepository? get feedRepository {
    final repository = _feedRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.feedRepository);
  }

  SubscriptionRepository? get subscriptionRepository {
    final repository = _subscriptionRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.subscriptionRepository);
  }

  StorefrontRepository? get storefrontRepository {
    final repository = _storefrontRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.storefrontRepository);
  }

  SupportGroupRepository? get supportGroupRepository {
    final repository = _supportGroupRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.supportGroupRepository);
  }

  LiveRoomRepository? get liveRoomRepository {
    final repository = _liveRoomRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.liveRoomRepository);
  }

  ReplayRepository? get replayRepository {
    final repository = _replayRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.replayRepository);
  }

  ModerationRepository? get moderationRepository {
    final repository = _moderationRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.moderationRepository);
  }

  CreatorContentRepository? get creatorContentRepository {
    final repository = _creatorContentRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.creatorContentRepository);
  }

  HospitalFacilityRepository? get hospitalFacilityRepository {
    final repository = _hospitalFacilityRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.hospitalFacilityRepository);
  }

  AdminEconomyRepository? get adminEconomyRepository {
    final repository = _adminEconomyRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.adminEconomyRepository);
  }

  UserProfileRepository? get userProfileRepository {
    final repository = _userProfileRepository;
    if (repository != null) {
      return repository;
    }

    final providers = _providers;
    if (providers == null) {
      return null;
    }

    return providers.read(providers.userProfileRepository);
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

  static LifeNestRouteDependencies? fromArguments(Object? arguments) {
    return switch (arguments) {
      LifeNestRouteDependencies dependencies => dependencies,
      LifeNestProviders providers => LifeNestRouteDependencies.fromProviders(
        providers,
      ),
      MarketplaceDiscoveryRepository repository => LifeNestRouteDependencies(
        marketplaceDiscoveryRepository: repository,
      ),
      UserProfileRepository repository => LifeNestRouteDependencies(
        userProfileRepository: repository,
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
      LifeNestAuthSessionController controller =>
        LifeNestRouteDependencies(authSessionController: controller),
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
            'Every registered LifeNest screen can be opened. Dispatcher evidence: ${summary.scaffoldedRoutes} scaffolded routes open concrete shells, while ${summary.plannedPreviewRoutes} planned route-preview routes and ${summary.reviewGatedPlaceholderRoutes} review-gated placeholders stay in the reusable preview surface.',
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

class _AnalyticsRouteShell extends StatelessWidget {
  const _AnalyticsRouteShell();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
        children: [
          LifeNestSurfaceCard(
            backgroundColor: const Color(0xFFF5F3FF),
            borderColor: const Color(0xFFDDD6FE),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(
                    color: const Color(0xFF7C3AED),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(
                    Icons.insights_outlined,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Analytics preview',
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Standalone analytics shell for platform overview and creator metrics routes. Commerce and wallet actions stay out of this surface.',
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          const Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              LifeNestStatCard(
                label: 'Active participants',
                value: '18.4k',
                trend: '+12% preview',
                icon: Icons.visibility_outlined,
              ),
              LifeNestStatCard(
                label: 'Creator support readiness',
                value: '7.2%',
                trend: '30-day window',
                icon: Icons.health_and_safety_outlined,
              ),
              LifeNestStatCard(
                label: 'Review-gated charts',
                value: '4',
                trend: 'Data contracts pending',
                icon: Icons.lock_outline_rounded,
              ),
            ],
          ),
          const SizedBox(height: 16),
          const LifeNestStatePanel.locked(
            title: 'Analytics data disconnected',
            body:
                'This route confirms navigation and layout only. Live analytics, exports, and attribution remain backend dependencies.',
            icon: Icons.query_stats_outlined,
          ),
        ],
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
