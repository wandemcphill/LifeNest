import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../features/awareness/ui/awareness_blood_shell.dart';
import '../../features/consultations/consultations.dart';
import '../../features/discovery/data/marketplace_discovery_repository.dart';
import '../../features/health_ai/health_ai.dart';
import '../../features/home/ui/home_feed_shell.dart';
import '../../features/creator_studio/screens/creator_studio_screen.dart';
import '../../features/health_vault/health_vault.dart';
import '../../features/medical/medical.dart';
import '../../features/notifications/data/notifications_repository.dart';
import '../../features/notifications/notification_screen.dart';
import '../../features/profile/profile_screen.dart';
import '../../features/protected_transactions/protected_transactions.dart';
import '../../features/route_previews/route_previews.dart';
import '../../features/search/ui/global_search_shell.dart';
import '../../features/wave3/ui/community_learning_shells.dart';
import '../../features/wave4/ui/commerce_creator_shells.dart';
import '../../features/wave6/ui/operations_profile_shells.dart';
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
    'S011',
    'S013',
    'S017',
    'S018',
    'S022',
    'S025',
    'S027',
    'S028',
    'S031',
    'S033',
    'S038',
    'S042',
    'S045',
    'S051',
    'S052',
    'S054',
    'S055',
    'S075',
    'S076',
    'S077',
    'S081',
    'S082',
    'S083',
    'S084',
    'S085',
  };

  const LifeNestRouteDispatcher._();

  static LifeNestRouteDispatchSummary get dispatchSummary =>
      LifeNestRouteDispatchSummary.fromRoutes(LifeNestUiRouteRegistry.routes);

  static Route<dynamic> Function(RouteSettings) onGenerateRouteWithProviders(
    LifeNestProviders providers, {
    String notificationUserId = 'demo-user',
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

    if (route.screenId == LifeNestUiRouteRegistry.searchOverlayScreenId) {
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
        repository: dependencies?.marketplaceDiscoveryRepository,
      ),
      'S011' => NotificationScreen(
        repository: dependencies?.notificationsRepository,
        userId: dependencies?.notificationUserId,
      ),
      'S013' => const HomeFeedShell(activeDistrict: DistrictRegistry.vively),
      'S017' || 'S018' || 'S022' => Wave3CommunityLearningShell.districtHomes(
        selectedDistrictToken: _districtTokenForRoute(route),
      ),
      'S025' => const ProfileScreen(),
      'S042' => const CreatorStudioScreen(),
      'S045' ||
      'S051' ||
      'S052' ||
      'S054' ||
      'S055' => const Wave4CommerceCreatorShell(),
      'S075' || 'S076' => const _AnalyticsRouteShell(),
      'S027' || 'S028' || 'S031' => const Wave3CommunityLearningShell.rooms(),
      'S033' => const Wave3CommunityLearningShell.supportGroups(),
      'S038' => const Wave3CommunityLearningShell.rooms(),
      'S077' => const Wave6OperationsProfileShell(),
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
    this.notificationUserId = 'demo-user',
    this.healthcareProviderProfessionalId = 'professional:demo',
  }) : _providers = providers,
       _marketplaceDiscoveryRepository = marketplaceDiscoveryRepository,
       _notificationsRepository = notificationsRepository,
       _reportInterpretationRepository = reportInterpretationRepository,
       _medicalProviderDiscoveryRepository = medicalProviderDiscoveryRepository,
       _healthcareProviderMarketplaceRepository =
           healthcareProviderMarketplaceRepository,
       _professionalReviewTriageRepository = professionalReviewTriageRepository,
       _protectedTransactionsRepository = protectedTransactionsRepository;

  factory LifeNestRouteDependencies.fromProviders(
    LifeNestProviders providers, {
    String notificationUserId = 'demo-user',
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
  final String notificationUserId;
  final String healthcareProviderProfessionalId;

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
