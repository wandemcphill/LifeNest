import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../config/lifenest_district_theme.dart';
import '../layout/lifenest_breakpoints.dart';
import '../widgets/lifenest_primitives.dart';

enum LifeNestHandrailDestination { home, districts, feed, rooms, profile }

extension LifeNestHandrailDestinationMeta on LifeNestHandrailDestination {
  String get label {
    return switch (this) {
      LifeNestHandrailDestination.home => 'Home',
      LifeNestHandrailDestination.districts => 'Districts',
      LifeNestHandrailDestination.feed => 'Feed',
      LifeNestHandrailDestination.rooms => 'Rooms',
      LifeNestHandrailDestination.profile => 'Profile',
    };
  }

  IconData get icon {
    return switch (this) {
      LifeNestHandrailDestination.home => Icons.home_outlined,
      LifeNestHandrailDestination.districts => Icons.grid_view_outlined,
      LifeNestHandrailDestination.feed => Icons.play_circle_outline_rounded,
      LifeNestHandrailDestination.rooms => Icons.groups_2_outlined,
      LifeNestHandrailDestination.profile => Icons.person_outline_rounded,
    };
  }

  IconData get selectedIcon {
    return switch (this) {
      LifeNestHandrailDestination.home => Icons.home_rounded,
      LifeNestHandrailDestination.districts => Icons.grid_view_rounded,
      LifeNestHandrailDestination.feed => Icons.play_circle_fill_rounded,
      LifeNestHandrailDestination.rooms => Icons.groups_2_rounded,
      LifeNestHandrailDestination.profile => Icons.person_rounded,
    };
  }
}

class LifeNestNavigationShell extends StatelessWidget {
  final Widget child;
  final LifeNestHandrailDestination selectedDestination;
  final LifeNestDistrict activeDistrict;
  final ValueChanged<LifeNestHandrailDestination>? onDestinationSelected;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;
  final VoidCallback? onSearchPressed;
  final VoidCallback? onNotificationsPressed;
  final VoidCallback? onCartPressed;
  final VoidCallback? onSafetyPressed;
  final VoidCallback? onAccountPressed;
  final bool isOffline;
  final int unreadNotifications;
  final int cartItemCount;
  final bool showCart;

  const LifeNestNavigationShell({
    super.key,
    required this.child,
    this.selectedDestination = LifeNestHandrailDestination.home,
    this.activeDistrict = DistrictRegistry.vively,
    this.onDestinationSelected,
    this.onDistrictSelected,
    this.onSearchPressed,
    this.onNotificationsPressed,
    this.onCartPressed,
    this.onSafetyPressed,
    this.onAccountPressed,
    this.isOffline = false,
    this.unreadNotifications = 0,
    this.cartItemCount = 0,
    this.showCart = true,
  });

  @override
  Widget build(BuildContext context) {
    final districtTheme = LifeNestDistrictThemeData.fromDistrict(
      activeDistrict,
    );

    return Theme(
      data: Theme.of(
        context,
      ).copyWith(extensions: <ThemeExtension<dynamic>>[districtTheme]),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final breakpoint = LifeNestBreakpoints.fromWidth(
            constraints.maxWidth,
          );
          final useRail = breakpoint.isExpanded;

          if (useRail) {
            return Scaffold(
              body: Row(
                children: [
                  LifeNestNavigationRail(
                    activeDistrict: activeDistrict,
                    selectedDestination: selectedDestination,
                    onDestinationSelected: onDestinationSelected,
                    onDistrictSelected: onDistrictSelected,
                    onSafetyPressed: onSafetyPressed,
                  ),
                  Expanded(
                    child: Column(
                      children: [
                        LifeNestShellTopBar(
                          activeDistrict: activeDistrict,
                          showDistrictRail: false,
                          showSafety: false,
                          onSearchPressed: onSearchPressed,
                          onNotificationsPressed: onNotificationsPressed,
                          onCartPressed: onCartPressed,
                          onSafetyPressed: onSafetyPressed,
                          onAccountPressed: onAccountPressed,
                          unreadNotifications: unreadNotifications,
                          cartItemCount: cartItemCount,
                          showCart: showCart,
                        ),
                        if (isOffline) const LifeNestOfflineBanner(),
                        Expanded(child: child),
                      ],
                    ),
                  ),
                ],
              ),
            );
          }

          return Scaffold(
            body: Column(
              children: [
                LifeNestShellTopBar(
                  activeDistrict: activeDistrict,
                  onSearchPressed: onSearchPressed,
                  onNotificationsPressed: onNotificationsPressed,
                  onCartPressed: onCartPressed,
                  onSafetyPressed: onSafetyPressed,
                  onAccountPressed: onAccountPressed,
                  unreadNotifications: unreadNotifications,
                  cartItemCount: cartItemCount,
                  showCart: showCart,
                ),
                if (isOffline) const LifeNestOfflineBanner(),
                LifeNestDistrictSwitcher(
                  activeDistrict: activeDistrict,
                  onDistrictSelected: onDistrictSelected,
                ),
                Expanded(child: child),
              ],
            ),
            bottomNavigationBar: LifeNestBottomHandrail(
              selectedDestination: selectedDestination,
              onDestinationSelected: onDestinationSelected,
            ),
          );
        },
      ),
    );
  }
}

class LifeNestShellTopBar extends StatelessWidget {
  final LifeNestDistrict activeDistrict;
  final VoidCallback? onSearchPressed;
  final VoidCallback? onNotificationsPressed;
  final VoidCallback? onCartPressed;
  final VoidCallback? onSafetyPressed;
  final VoidCallback? onAccountPressed;
  final int unreadNotifications;
  final int cartItemCount;
  final bool showCart;
  final bool showSafety;
  final bool showDistrictRail;

  const LifeNestShellTopBar({
    super.key,
    required this.activeDistrict,
    this.onSearchPressed,
    this.onNotificationsPressed,
    this.onCartPressed,
    this.onSafetyPressed,
    this.onAccountPressed,
    this.unreadNotifications = 0,
    this.cartItemCount = 0,
    this.showCart = true,
    this.showSafety = true,
    this.showDistrictRail = true,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final district = Color(activeDistrict.primaryColorValue);

    return SafeArea(
      bottom: false,
      child: Container(
        constraints: const BoxConstraints(minHeight: 64),
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
        decoration: BoxDecoration(
          color: theme.colorScheme.surface,
          border: Border(
            bottom: BorderSide(color: theme.colorScheme.outlineVariant),
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: district,
                borderRadius: BorderRadius.circular(8),
              ),
              alignment: Alignment.center,
              child: const Text(
                'L',
                style: TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.w900,
                  fontSize: 20,
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    activeDistrict.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  Text(
                    'LifeNest',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.labelSmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
            ),
            _IconSlot(
              tooltip: 'Search',
              icon: Icons.search_rounded,
              onPressed: onSearchPressed,
            ),
            _BadgedIconSlot(
              tooltip: 'Notifications',
              icon: Icons.notifications_none_rounded,
              count: unreadNotifications,
              onPressed: onNotificationsPressed,
            ),
            if (showCart)
              _BadgedIconSlot(
                tooltip: 'Cart',
                icon: Icons.shopping_bag_outlined,
                count: cartItemCount,
                onPressed: onCartPressed,
              ),
            if (showSafety) _SafetySlot(onPressed: onSafetyPressed),
            _IconSlot(
              tooltip: 'Account',
              icon: Icons.person_outline_rounded,
              onPressed: onAccountPressed,
            ),
          ],
        ),
      ),
    );
  }
}

class LifeNestDistrictSwitcher extends StatelessWidget {
  final LifeNestDistrict activeDistrict;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;

  const LifeNestDistrictSwitcher({
    super.key,
    required this.activeDistrict,
    this.onDistrictSelected,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      height: 56,
      width: double.infinity,
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        border: Border(
          bottom: BorderSide(color: theme.colorScheme.outlineVariant),
        ),
      ),
      child: ListView.separated(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        scrollDirection: Axis.horizontal,
        itemBuilder: (context, index) {
          final district = DistrictRegistry.districts[index];
          return LifeNestDistrictChip(
            district: district,
            selected: district.id == activeDistrict.id,
            locked: district.id == DistrictRegistry.nextGen.id,
            onTap: () => onDistrictSelected?.call(district),
          );
        },
        separatorBuilder: (context, index) => const SizedBox(width: 8),
        itemCount: DistrictRegistry.districts.length,
      ),
    );
  }
}

class LifeNestNavigationRail extends StatelessWidget {
  final LifeNestDistrict activeDistrict;
  final LifeNestHandrailDestination selectedDestination;
  final ValueChanged<LifeNestHandrailDestination>? onDestinationSelected;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;
  final VoidCallback? onSafetyPressed;

  const LifeNestNavigationRail({
    super.key,
    required this.activeDistrict,
    required this.selectedDestination,
    this.onDestinationSelected,
    this.onDistrictSelected,
    this.onSafetyPressed,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return SafeArea(
      right: false,
      child: Container(
        width: 248,
        color: const Color(0xFF111112),
        padding: const EdgeInsets.fromLTRB(14, 16, 14, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: Color(activeDistrict.primaryColorValue),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  alignment: Alignment.center,
                  child: const Text(
                    'L',
                    style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                const Expanded(
                  child: Text(
                    'LifeNest',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w900,
                      fontSize: 18,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            LifeNestStatusBadge(
              label: activeDistrict.label,
              icon: Icons.circle,
              color: Color(activeDistrict.primaryColorValue),
            ),
            const SizedBox(height: 18),
            for (final destination in LifeNestHandrailDestination.values)
              _RailDestinationTile(
                destination: destination,
                selected: selectedDestination == destination,
                onTap: () => onDestinationSelected?.call(destination),
              ),
            const SizedBox(height: 16),
            Text(
              'Districts',
              style: theme.textTheme.labelMedium?.copyWith(
                color: Colors.white70,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: ListView.separated(
                itemCount: DistrictRegistry.districts.length,
                separatorBuilder: (context, index) => const SizedBox(height: 6),
                itemBuilder: (context, index) {
                  final district = DistrictRegistry.districts[index];
                  final selected = district.id == activeDistrict.id;
                  final locked = district.id == DistrictRegistry.nextGen.id;
                  return _RailDistrictTile(
                    district: district,
                    selected: selected,
                    locked: locked,
                    onTap: locked
                        ? null
                        : () => onDistrictSelected?.call(district),
                  );
                },
              ),
            ),
            const SizedBox(height: 12),
            _RailUtilityTile(
              icon: Icons.settings_outlined,
              label: 'Settings',
              onTap: () {},
            ),
            const SizedBox(height: 8),
            _RailSafetyTile(onTap: onSafetyPressed),
          ],
        ),
      ),
    );
  }
}

class LifeNestBottomHandrail extends StatelessWidget {
  final LifeNestHandrailDestination selectedDestination;
  final ValueChanged<LifeNestHandrailDestination>? onDestinationSelected;

  const LifeNestBottomHandrail({
    super.key,
    required this.selectedDestination,
    this.onDestinationSelected,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final district = context.lifeNestDistrictTheme;

    return SafeArea(
      top: false,
      child: Container(
        height: 72,
        decoration: BoxDecoration(
          color: theme.colorScheme.surface,
          border: Border(
            top: BorderSide(color: theme.colorScheme.outlineVariant),
          ),
        ),
        child: Row(
          children: [
            for (final destination in LifeNestHandrailDestination.values)
              _HandrailItem(
                destination: destination,
                selected: selectedDestination == destination,
                activeColor: district.primary,
                onTap: onDestinationSelected,
              ),
          ],
        ),
      ),
    );
  }
}

class _RailDestinationTile extends StatelessWidget {
  final LifeNestHandrailDestination destination;
  final bool selected;
  final VoidCallback? onTap;

  const _RailDestinationTile({
    required this.destination,
    required this.selected,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return _RailUtilityTile(
      icon: selected ? destination.selectedIcon : destination.icon,
      label: destination.label,
      selected: selected,
      onTap: onTap,
    );
  }
}

class _RailUtilityTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback? onTap;

  const _RailUtilityTile({
    required this.icon,
    required this.label,
    this.selected = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 44),
          margin: const EdgeInsets.only(bottom: 4),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            color: selected ? const Color(0x21FFFFFF) : Colors.transparent,
            borderRadius: BorderRadius.circular(8),
          ),
          child: Row(
            children: [
              Icon(icon, color: selected ? Colors.white : Colors.white70),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: selected ? Colors.white : Colors.white70,
                    fontWeight: selected ? FontWeight.w900 : FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RailDistrictTile extends StatelessWidget {
  final LifeNestDistrict district;
  final bool selected;
  final bool locked;
  final VoidCallback? onTap;

  const _RailDistrictTile({
    required this.district,
    required this.selected,
    required this.locked,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = Color(district.primaryColorValue);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: locked ? null : onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 40),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            color: selected
                ? color.withValues(alpha: 0.28)
                : Colors.transparent,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(
              color: selected ? color.withValues(alpha: 0.5) : Colors.white10,
            ),
          ),
          child: Row(
            children: [
              Icon(
                locked ? Icons.lock_outline_rounded : Icons.circle,
                size: locked ? 16 : 10,
                color: locked ? Colors.white38 : color,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  district.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: locked ? Colors.white38 : Colors.white,
                    fontWeight: selected ? FontWeight.w900 : FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RailSafetyTile extends StatelessWidget {
  final VoidCallback? onTap;

  const _RailSafetyTile({this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(8),
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 48),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            color: const Color(0xFF7A1A1A),
            borderRadius: BorderRadius.circular(8),
          ),
          child: const Row(
            children: [
              Icon(Icons.health_and_safety_outlined, color: Colors.white),
              SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Safety',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HandrailItem extends StatelessWidget {
  final LifeNestHandrailDestination destination;
  final bool selected;
  final Color activeColor;
  final ValueChanged<LifeNestHandrailDestination>? onTap;

  const _HandrailItem({
    required this.destination,
    required this.selected,
    required this.activeColor,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final foreground = selected
        ? activeColor
        : theme.colorScheme.onSurfaceVariant;

    return Expanded(
      child: Semantics(
        button: true,
        selected: selected,
        label: destination.label,
        child: InkWell(
          onTap: () => onTap?.call(destination),
          child: SizedBox(
            height: 72,
            child: Stack(
              alignment: Alignment.topCenter,
              children: [
                AnimatedContainer(
                  duration: const Duration(milliseconds: 140),
                  width: selected ? 34 : 0,
                  height: 2,
                  color: activeColor,
                ),
                Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        selected ? destination.selectedIcon : destination.icon,
                        color: foreground,
                        size: 22,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        destination.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: foreground,
                          fontSize: 11,
                          fontWeight: selected
                              ? FontWeight.w800
                              : FontWeight.w600,
                        ),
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

class _IconSlot extends StatelessWidget {
  final String tooltip;
  final IconData icon;
  final VoidCallback? onPressed;

  const _IconSlot({required this.tooltip, required this.icon, this.onPressed});

  @override
  Widget build(BuildContext context) {
    return IconButton(tooltip: tooltip, onPressed: onPressed, icon: Icon(icon));
  }
}

class _BadgedIconSlot extends StatelessWidget {
  final String tooltip;
  final IconData icon;
  final int count;
  final VoidCallback? onPressed;

  const _BadgedIconSlot({
    required this.tooltip,
    required this.icon,
    required this.count,
    this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    final badgeVisible = count > 0;

    return Semantics(
      button: true,
      enabled: onPressed != null,
      label: badgeVisible
          ? '$tooltip, ${count > 99 ? '99 plus' : count} unread'
          : tooltip,
      child: ExcludeSemantics(
        child: Badge(
          isLabelVisible: badgeVisible,
          label: Text(count > 99 ? '99+' : '$count'),
          child: _IconSlot(tooltip: tooltip, icon: icon, onPressed: onPressed),
        ),
      ),
    );
  }
}

class _SafetySlot extends StatelessWidget {
  final VoidCallback? onPressed;

  const _SafetySlot({this.onPressed});

  @override
  Widget build(BuildContext context) {
    return IconButton.filledTonal(
      tooltip: 'Safety resources',
      onPressed: onPressed,
      style: IconButton.styleFrom(
        backgroundColor: const Color(0xFFFFF3E6),
        foregroundColor: const Color(0xFF9A3412),
        minimumSize: const Size.square(48),
      ),
      icon: const Icon(Icons.health_and_safety_outlined),
    );
  }
}
