import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../core/config/lifenest_imagery.dart';
import '../core/navigation/lifenest_navigation_shell.dart';
import '../core/navigation/lifenest_route_dispatcher.dart';
import '../core/providers/lifenest_providers.dart';
import '../core/services/feature_flags_repository.dart';
import '../core/widgets/feature_gate.dart';
import '../core/widgets/lifenest_network_image.dart';
import '../core/widgets/lifenest_primitives.dart';
import '../features/assistant/ui/ask_lifenest_screen.dart';
import '../features/awareness/ui/awareness_blood_shell.dart';
import '../features/cart/ui/cart_screen.dart';
import '../features/content_license/ui/creator_licensing_screen.dart';
import '../features/life_network/ui/life_network_home_screen.dart';
import '../features/feed/ui/fyp_reels_shell.dart';
import '../features/health_vault/health_vault.dart';
import '../features/home/ui/home_feed_shell.dart';
import '../features/notifications/notification_screen.dart';
import '../features/profile/ui/profile_shell.dart';
import '../features/wave3/ui/community_learning_shells.dart';

class AppShell extends StatefulWidget {
  const AppShell({
    super.key,
    LifeNestProviders? providers,
    this.notificationUserId = 'demo-user',
    this.onSignedOut,
  }) : _providersOverride = providers;

  final LifeNestProviders? _providersOverride;
  final String notificationUserId;
  final VoidCallback? onSignedOut;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  late final LifeNestProviders _providers =
      widget._providersOverride ?? LifeNestProviders.fromEnvironment();
  LifeNestHandrailDestination _selectedDestination =
      LifeNestHandrailDestination.home;
  LifeNestDistrict _activeDistrict = DistrictRegistry.vively;
  int _unreadNotifications = 0;

  @override
  void initState() {
    super.initState();
    _refreshUnreadNotifications();
  }

  @override
  void didUpdateWidget(covariant AppShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.notificationUserId != widget.notificationUserId) {
      _refreshUnreadNotifications();
    }
  }

  void _selectDestination(LifeNestHandrailDestination destination) {
    setState(() {
      _selectedDestination = destination;
    });
  }

  void _selectDistrict(LifeNestDistrict district) {
    setState(() {
      _activeDistrict = district;
      _selectedDestination = LifeNestHandrailDestination.districts;
    });
  }

  void _openSearch() {
    Navigator.of(context).pushNamed('/search');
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

  Future<void> _openAccountMenu() async {
    final controller = _providers.read(_providers.authSessionController);
    final session = await controller.sessionStore.read();
    if (!mounted) {
      return;
    }

    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheetContext) {
        return SafeArea(
          child: SingleChildScrollView(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  LifeNestStatePanel.locked(
                    icon: Icons.person_outline_rounded,
                    title: 'Account',
                    body: session == null
                        ? 'No active session is stored locally.'
                        : '${session.user.fullName} is signed in locally.',
                  ),
                  const SizedBox(height: 12),
                if (session != null) ...[
                  LifeNestSurfaceCard(
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            session.user.fullName,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(session.user.email),
                          Text('Role: ${session.user.role}'),
                          Text('Trust state: ${session.user.trustState}'),
                        ],
                      ),
                  ),
                  const SizedBox(height: 12),
                ],
                FilledButton.tonalIcon(
                  onPressed: () {
                    Navigator.of(sheetContext).pop();
                    Navigator.of(context).pushNamed('/settings');
                  },
                  icon: const Icon(Icons.settings_outlined),
                  label: const Text('Open settings'),
                ),
                const SizedBox(height: 8),
                FilledButton.tonalIcon(
                  onPressed: () async {
                    Navigator.of(sheetContext).pop();
                    await _providers.clearRealtimeSession();
                    await controller.logout();
                    widget.onSignedOut?.call();
                  },
                    icon: const Icon(Icons.logout_rounded),
                    label: const Text('Sign out'),
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton(
                    onPressed: () => Navigator.of(sheetContext).pop(),
                    child: const Text('Close'),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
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
      if (!mounted) {
        return;
      }

      setState(() {
        _unreadNotifications = 0;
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
                const LifeNestStatePanel.locked(
                  icon: Icons.health_and_safety_outlined,
                  title: 'Safety resources',
                  body:
                      'Your private health tools and community support, always a tap away.',
                ),
                const SizedBox(height: 12),
                _SafetyResourceTile(
                  icon: Icons.forum_outlined,
                  title: 'Ask LifeNest',
                  body: 'Get grounded answers on donating, care, or a health topic.',
                  onTap: () {
                    openResource(
                      '/assistant',
                      (_) => FeatureGate(
                        repository: _providers.read(
                          _providers.featureFlagsRepository,
                        ),
                        flag: LifeNestFeatureFlags.aiAssistant,
                        child: AskLifeNestScreen(
                          repository: _providers.read(
                            _providers.assistantRepository,
                          ),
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
                const SizedBox(height: 10),
                _SafetyResourceTile(
                  icon: Icons.diversity_1_outlined,
                  title: 'Life Network',
                  body:
                      'Donate, book care, and redeem Life Credits — all in one place.',
                  onTap: () {
                    openResource(
                      '/life',
                      (_) => FeatureGate(
                        repository: _providers.read(
                          _providers.featureFlagsRepository,
                        ),
                        flag: LifeNestFeatureFlags.lifeNetwork,
                        child: LifeNetworkHomeScreen(
                          repository: _providers.read(
                            _providers.lifeNetworkRepository,
                          ),
                          featureFlagsRepository: _providers.read(
                            _providers.featureFlagsRepository,
                          ),
                          onOpenAwareness: () => rootNavigator.push(
                            MaterialPageRoute<void>(
                              settings: RouteSettings(
                                name: LifeNestRouteDispatcher.awarenessPath,
                              ),
                              builder: (_) => AwarenessBloodShell(
                                repository: _providers.read(
                                  _providers.awarenessRepository,
                                ),
                              ),
                            ),
                          ),
                          onAskLifeNest: () => rootNavigator.push(
                            MaterialPageRoute<void>(
                              settings: const RouteSettings(name: '/assistant'),
                              builder: (_) => FeatureGate(
                                repository: _providers.read(
                                  _providers.featureFlagsRepository,
                                ),
                                flag: LifeNestFeatureFlags.aiAssistant,
                                child: AskLifeNestScreen(
                                  repository: _providers.read(
                                    _providers.assistantRepository,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    );
                  },
                ),
                const SizedBox(height: 10),
                _SafetyResourceTile(
                  icon: Icons.workspace_premium_outlined,
                  title: 'Content licensing',
                  body:
                      'Creators: license your reels to hospitals, NGOs, and universities.',
                  onTap: () {
                    openResource(
                      '/content-licenses',
                      (_) => CreatorLicensingScreen(
                        repository: _providers.read(
                          _providers.contentLicenseRepository,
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

  Widget _buildBody() {
    switch (_selectedDestination) {
      case LifeNestHandrailDestination.home:
        return HomeFeedShell(
          activeDistrict: _activeDistrict,
          onDistrictSelected: _selectDistrict,
        );
      case LifeNestHandrailDestination.districts:
        return _DistrictsSurface(
          activeDistrict: _activeDistrict,
          onDistrictSelected: _selectDistrict,
        );
      case LifeNestHandrailDestination.feed:
        return FypReelsShell(
          activeCategory: _activeDistrict.id,
          repository: _providers.read(_providers.nestReelRepository),
        );
      case LifeNestHandrailDestination.rooms:
        return Wave3CommunityLearningShell(
          selectedDistrictToken: _activeDistrict.token,
        );
      case LifeNestHandrailDestination.profile:
        return ProfileShell(
          providers: _providers,
          activeDistrict: _activeDistrict,
          onSignedOut: widget.onSignedOut,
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
      onNotificationsPressed: _openNotifications,
      onCartPressed: () async {
        await Navigator.of(context).pushNamed('/cart');
        if (mounted) setState(() {}); // refresh cart badge after returning
      },
      onAccountPressed: _openAccountMenu,
      unreadNotifications: _unreadNotifications,
      cartItemCount: _activeDistrict.id == DistrictRegistry.nextGen.id
          ? 0
          : LifeNestCart.itemCount,
      showCart: _activeDistrict.id != DistrictRegistry.nextGen.id,
      child: _buildBody(),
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

class _DistrictsSurface extends StatelessWidget {
  final LifeNestDistrict activeDistrict;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;

  const _DistrictsSurface({
    required this.activeDistrict,
    this.onDistrictSelected,
  });

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 112),
        children: [
          const _SectionTitle(
            title: 'Districts',
            subtitle:
                'Six wellness communities, each with its own experts, rooms, and creators. '
                'Tap one to make it your home.',
          ),
          const SizedBox(height: 16),
          for (final district in DistrictRegistry.districts)
            _DistrictTile(
              district: district,
              selected: district.id == activeDistrict.id,
              locked: district.id == DistrictRegistry.nextGen.id,
              onTap: district.id == DistrictRegistry.nextGen.id
                  ? null
                  : () => onDistrictSelected?.call(district),
            ),
        ],
      ),
    );
  }
}

class _DistrictTile extends StatelessWidget {
  final LifeNestDistrict district;
  final bool selected;
  final bool locked;
  final VoidCallback? onTap;

  const _DistrictTile({
    required this.district,
    this.selected = false,
    this.locked = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final primary = Color(district.primaryColorValue);

    return Padding(
      key: ValueKey('district-tile-${district.id}'),
      padding: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(8),
          onTap: locked ? null : onTap,
          child: Ink(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Color(district.softColorValue),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(
                color: selected ? primary : primary.withValues(alpha: 0.24),
                width: selected ? 2 : 1,
              ),
            ),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: SizedBox(
                    width: 56,
                    height: 56,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        LifeNestNetworkImage(
                          imageUrl: LifeNestImagery.forDistrict(district.id),
                          fallbackColor: primary,
                          fallbackIcon: Icons.spa_outlined,
                        ),
                        if (locked)
                          const ColoredBox(
                            color: Color(0x99000000),
                            child: Center(
                              child: Icon(
                                Icons.lock_outline_rounded,
                                color: Colors.white,
                                size: 22,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              district.label,
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 16,
                              ),
                            ),
                          ),
                          if (selected)
                            const LifeNestStatusBadge(
                              label: 'Active',
                              icon: Icons.check_circle_outline_rounded,
                            ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        district.summary,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: 6),
                      Text(
                        locked ? 'Coming soon' : 'Tap to open',
                        style: Theme.of(context).textTheme.labelSmall,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String title;
  final String subtitle;

  const _SectionTitle({required this.title, required this.subtitle});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 8),
        Text(subtitle, style: Theme.of(context).textTheme.bodyMedium),
      ],
    );
  }
}
