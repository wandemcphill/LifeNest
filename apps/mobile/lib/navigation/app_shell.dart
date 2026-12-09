import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../core/navigation/lifenest_navigation_shell.dart';
import '../core/navigation/lifenest_route_dispatcher.dart';
import '../core/providers/lifenest_providers.dart';
import '../core/widgets/lifenest_primitives.dart';
import '../features/awareness/ui/awareness_blood_shell.dart';
import '../features/care/data/crisis_support_repository.dart';
import '../features/care/ui/crisis_support_screen.dart';
import '../features/consultations/consultations.dart';
import '../features/feed/ui/fyp_reels_shell.dart';
import '../features/health_vault/health_vault.dart';
import '../features/herbalnest/screens/herbal_market_screen.dart';
import '../features/districts/ui/district_experience_home.dart';
import '../features/home/ui/home_feed_shell.dart';
import '../features/nextgen/nextgen.dart';
import '../features/notifications/notification_screen.dart';
import '../features/profile/ui/profile_dashboard.dart';
import '../features/rooms/ui/live_rooms_board.dart';
import '../features/storefronts/data/storefront_cart_repository.dart';
import '../features/Vively/ui/vively_home_screen.dart';

class AppShell extends StatefulWidget {
  const AppShell({
    super.key,
    LifeNestProviders? providers,
    this.notificationUserId = '',
    this.accountId,
    this.accountName,
    this.initialDistrict,
    this.startSignedIn = false,
  }) : _providersOverride = providers;

  final LifeNestProviders? _providersOverride;
  final String notificationUserId;
  final String? accountId;
  final String? accountName;
  final LifeNestDistrict? initialDistrict;
  final bool startSignedIn;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  late final LifeNestProviders _providers =
      widget._providersOverride ?? LifeNestProviders.fromEnvironment();
  late final NextGenRepository _nextGenRepository = NextGenRepository(
    _providers.read(_providers.apiClient),
  );
  late final ConsultationRepository _consultations = ConsultationRepository(
    _providers.read(_providers.apiClient),
  );
  late final FacilityDirectoryRepository _facilities =
      FacilityDirectoryRepository(_providers.read(_providers.apiClient));
  late final ContentDetailRepository _districtContent = ContentDetailRepository(
    _providers.read(_providers.apiClient),
  );
  late final StorefrontCartRepository _storefrontCarts =
      StorefrontCartRepository(_providers.read(_providers.apiClient));
  LifeNestHandrailDestination _selectedDestination =
      LifeNestHandrailDestination.home;
  late LifeNestDistrict? _activeDistrict = widget.initialDistrict;
  int _unreadNotifications = 0;
  int _cartItemCount = 0;

  @override
  void initState() {
    super.initState();
    _refreshUnreadNotifications();
    _refreshCartCount();
  }

  @override
  void didUpdateWidget(covariant AppShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.notificationUserId != widget.notificationUserId) {
      _refreshUnreadNotifications();
    }
    if (oldWidget.accountId != widget.accountId) {
      _refreshCartCount();
    }
  }

  void _selectDestination(LifeNestHandrailDestination destination) {
    setState(() {
      _selectedDestination = destination;
    });
  }

  String? _districtSaveError;

  void _selectDistrict(LifeNestDistrict district) {
    setState(() {
      final openingHome = _activeDistrict == null;
      _activeDistrict = district;
      _districtSaveError = null;
      _selectedDestination = openingHome
          ? LifeNestHandrailDestination.home
          : LifeNestHandrailDestination.districts;
    });
    final userId = (widget.accountId ?? widget.notificationUserId).trim();
    if (userId.isEmpty) {
      return;
    }
    _persistDistrict(userId, district);
  }

  Future<void> _persistDistrict(String userId, LifeNestDistrict district) async {
    try {
      await _providers
          .read(_providers.memberProfileRepository)
          .selectDistrict(userId, district.id);
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _districtSaveError = 'District choice was not saved.';
      });
    }
  }

  LifeNestRouteDependencies _routeArgs() {
    return LifeNestRouteDependencies(
      providers: _providers,
      notificationUserId: widget.accountId ?? widget.notificationUserId,
      startSignedIn: widget.startSignedIn,
    );
  }

  void _openRoute(String route) {
    Navigator.of(context).pushNamed(route, arguments: _routeArgs());
  }

  void _openSearch() {
    _openRoute('/search');
  }

  Future<void> _openNotifications() async {
    final repository = _providers.read(_providers.notificationsRepository);
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        settings: const RouteSettings(name: '/notifications'),
        builder: (_) => NotificationScreen(
          repository: repository,
          userId: widget.notificationUserId,
        ),
      ),
    );
    await _refreshUnreadNotifications();
  }

  Future<void> _refreshUnreadNotifications() async {
    try {
      final count = await _providers
          .read(_providers.notificationsRepository)
          .unreadCount(widget.notificationUserId);

      if (!mounted) {
        return;
      }

      setState(() {
        _unreadNotifications = count;
      });
    } catch (_) {
      // Keep the last known unread count; a failed refresh is not an empty inbox.
      return;
    }
  }

  Future<void> _refreshCartCount() async {
    final accountId = widget.accountId?.trim() ?? '';
    if (accountId.isEmpty) {
      if (!mounted || _cartItemCount == 0) {
        return;
      }
      setState(() {
        _cartItemCount = 0;
      });
      return;
    }
    try {
      final count = await _storefrontCarts.itemCount(accountId);
      if (!mounted) {
        return;
      }
      setState(() {
        _cartItemCount = count;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _cartItemCount = 0;
      });
    }
  }

  void _showSafetyResources() {
    final rootNavigator = Navigator.of(context);

    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheetContext) {
        void openResource(String routeName, WidgetBuilder builder) {
          Navigator.of(sheetContext).pop();
          rootNavigator.push(
            MaterialPageRoute<void>(
              settings: RouteSettings(name: routeName),
              builder: builder,
            ),
          );
        }

        return SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const LifeNestStatePanel(
                  icon: Icons.health_and_safety_outlined,
                  title: 'Safety resources',
                  body:
                      'Crisis support, Health Vault, and awareness campaigns are open.',
                ),
                const SizedBox(height: 12),
                _SafetyResourceTile(
                  icon: Icons.support_agent_outlined,
                  title: 'Crisis support',
                  body:
                      'Public Nigeria lines and a review flag. LifeNest does not place the call.',
                  onTap: () {
                    openResource(
                      '/support/crisis',
                      (_) => CrisisSupportScreen(
                        repository: CrisisSupportRepository(
                          client: _providers.read(_providers.apiClient),
                        ),
                      ),
                    );
                  },
                ),
                const SizedBox(height: 10),
                _SafetyResourceTile(
                  icon: Icons.enhanced_encryption_outlined,
                  title: 'Health Vault',
                  body: 'Private saves, report metadata, AI notes, milestones.',
                  onTap: () {
                    openResource(
                      LifeNestRouteDispatcher.healthVaultPath,
                      (_) => HealthVaultShell(
                        repository: _providers.read(
                          _providers.healthVaultRepository,
                        ),
                      ),
                    );
                  },
                ),
                const SizedBox(height: 10),
                _SafetyResourceTile(
                  icon: Icons.campaign_outlined,
                  title: 'Awareness network',
                  body: 'Community campaigns, blood requests, impact signals.',
                  onTap: () {
                    openResource(
                      LifeNestRouteDispatcher.awarenessPath,
                      (_) => AwarenessBloodShell(
                        repository: _providers.read(
                          _providers.awarenessRepository,
                        ),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _startBoard() {
    return DistrictStartBoard(onDistrictSelected: _selectDistrict);
  }

  Widget _buildBody() {
    final district = _activeDistrict;
    switch (_selectedDestination) {
      case LifeNestHandrailDestination.home:
        if (district == null) {
          return _startBoard();
        }
        if (district.id == DistrictRegistry.vively.id) {
          return VivelyHomeScreen(
            repository: _providers.read(_providers.vivelyRepository),
            seedOnFailure: widget.startSignedIn,
            onOpenCollection: (_) => _openRoute('/search'),
            onJoinCircle: (circle) =>
                _openRoute(circle.isLive ? '/live' : '/support/groups'),
            onOpenGuide: (_) => _openRoute('/search'),
            onLogCheckIn: () => _openRoute('/health-vault'),
          );
        }
        if (district.id == DistrictRegistry.thriveMen.id) {
          return DistrictExperienceHome(
            districtLabel: district.label,
            districtId: district.id,
            repository: _providers.read(_providers.thrivemenHomeRepository),
            onOpenTopic: (_) => _openRoute('/search'),
            onOpenRoom: (_) => _openRoute('/live'),
            onLogCheckIn: () => _openRoute('/health-vault'),
          );
        }
        if (district.id == DistrictRegistry.fitCircle.id) {
          return DistrictExperienceHome(
            districtLabel: district.label,
            districtId: district.id,
            repository: _providers.read(_providers.fitCircleHomeRepository),
            onOpenTopic: (_) => _openRoute('/search'),
            onOpenRoom: (_) => _openRoute('/live'),
            onLogCheckIn: () => _openRoute('/health-vault'),
          );
        }
        if (district.id == DistrictRegistry.nextGen.id) {
          return NextGenHomeScreen(repository: _nextGenRepository);
        }
        if (district.id == DistrictRegistry.medSphere.id) {
          return MedsphereHomeScreen(
            consultations: _consultations,
            facilities: _facilities,
            content: _districtContent,
          );
        }
        if (district.id == DistrictRegistry.herbalNest.id) {
          return HerbalNestHomeScreen(repository: _storefrontCarts);
        }
        return HomeFeedShell(
          activeDistrict: district,
          onDistrictSelected: _selectDistrict,
          nestReelRepository: _providers.read(_providers.nestReelRepository),
          discoveryRepository: _providers.read(
            _providers.marketplaceDiscoveryRepository,
          ),
          liveRoomRepository: _providers.read(_providers.liveRoomRepository),
          accountId: widget.accountId,
        );
      case LifeNestHandrailDestination.districts:
        if (district == null) {
          return _startBoard();
        }
        return DistrictBoard(
          activeDistrict: district,
          onDistrictSelected: _selectDistrict,
          nestReelRepository: _providers.read(_providers.nestReelRepository),
          discoveryRepository: _providers.read(
            _providers.marketplaceDiscoveryRepository,
          ),
          liveRoomRepository: _providers.read(_providers.liveRoomRepository),
          accountId: widget.accountId,
        );
      case LifeNestHandrailDestination.feed:
        if (district == null) {
          return _startBoard();
        }
        return FypReelsShell(
          activeCategory: district.id,
          repository: _providers.read(_providers.nestReelRepository),
          onSearchPressed: _openSearch,
          onNotificationsPressed: _openNotifications,
        );
      case LifeNestHandrailDestination.rooms:
        return LiveRoomsBoard(
          liveRoomRepository: _providers.read(_providers.liveRoomRepository),
          supportGroupRepository: _providers.read(
            _providers.supportGroupRepository,
          ),
          replayRepository: _providers.read(_providers.replayRepository),
          accountId: widget.accountId,
        );
      case LifeNestHandrailDestination.profile:
        return ProfileDashboard(
          walletRepository: _providers.read(_providers.walletRepository),
          discoveryRepository: _providers.read(
            _providers.marketplaceDiscoveryRepository,
          ),
          providers: _providers,
          sessionController: _providers.read(_providers.authSessionController),
          accountId: widget.accountId,
          accountName: widget.accountName,
          districtLabel: _activeDistrict?.label,
          startSignedIn: widget.startSignedIn,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    return LifeNestNavigationShell(
      activeDistrict: _activeDistrict,
      selectedDestination: _selectedDestination,
      onDestinationSelected: _selectDestination,
      onDistrictSelected: _selectDistrict,
      onSearchPressed: _openSearch,
      onSafetyPressed: _showSafetyResources,
      onSettingsPressed: () => _openRoute('/settings'),
      onNotificationsPressed: _openNotifications,
      onCartPressed: () async {
        await Navigator.of(
          context,
        ).pushNamed('/cart', arguments: _routeArgs());
        await _refreshCartCount();
      },
      unreadNotifications: _unreadNotifications,
      cartItemCount: _cartItemCount,
      showCart: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_districtSaveError != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              child: Text(
                _districtSaveError!,
                key: const ValueKey('district-save-error'),
              ),
            ),
          Expanded(child: _buildBody()),
        ],
      ),
    );
  }
}

class _SafetyResourceTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String body;
  final VoidCallback onTap;

  const _SafetyResourceTile({
    required this.icon,
    required this.title,
    required this.body,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      onTap: onTap,
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: const Color(0xFF0F766E).withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(icon, color: const Color(0xFF0F766E)),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  body,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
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
