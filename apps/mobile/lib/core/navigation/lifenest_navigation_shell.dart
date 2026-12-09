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
  final LifeNestDistrict? activeDistrict;
  final ValueChanged<LifeNestHandrailDestination>? onDestinationSelected;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;
  final VoidCallback? onSearchPressed;
  final VoidCallback? onNotificationsPressed;
  final VoidCallback? onCartPressed;
  final VoidCallback? onSafetyPressed;
  final VoidCallback? onSettingsPressed;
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
    this.onSettingsPressed,
    this.isOffline = false,
    this.unreadNotifications = 0,
    this.cartItemCount = 0,
    this.showCart = true,
  });

  @override
  Widget build(BuildContext context) {
    final districtTheme = LifeNestDistrictThemeData.paper;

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
              backgroundColor: const Color(0xFFF6F6F2),
              body: Row(
                children: [
                  LifeNestNavigationRail(
                    activeDistrict: activeDistrict,
                    selectedDestination: selectedDestination,
                    onDestinationSelected: onDestinationSelected,
                    onDistrictSelected: onDistrictSelected,
                    onSafetyPressed: onSafetyPressed,
                    onSettingsPressed: onSettingsPressed,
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
            backgroundColor: const Color(0xFFF6F6F2),
            body: Column(
              children: [
                LifeNestShellTopBar(
                  activeDistrict: activeDistrict,
                  onSearchPressed: onSearchPressed,
                  onNotificationsPressed: onNotificationsPressed,
                  onCartPressed: onCartPressed,
                  onSafetyPressed: onSafetyPressed,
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
  final LifeNestDistrict? activeDistrict;
  final VoidCallback? onSearchPressed;
  final VoidCallback? onNotificationsPressed;
  final VoidCallback? onCartPressed;
  final VoidCallback? onSafetyPressed;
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
    this.unreadNotifications = 0,
    this.cartItemCount = 0,
    this.showCart = true,
    this.showSafety = true,
    this.showDistrictRail = true,
  });

  @override
  Widget build(BuildContext context) {
    final title = activeDistrict?.label ?? 'LifeNest';

    return SafeArea(
      bottom: false,
      child: Container(
        constraints: const BoxConstraints(minHeight: 62),
        padding: const EdgeInsets.fromLTRB(16, 8, 10, 8),
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(
            bottom: BorderSide(color: Color(0xFFE3E6E0)),
          ),
        ),
        child: Row(
          children: [
            const _LifeNestMark(size: 32),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontFamily: 'Georgia',
                  fontSize: 21,
                  letterSpacing: -0.3,
                  fontWeight: FontWeight.w700,
                  color: Color(0xFF121C17),
                ),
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
            if (showSafety) ...[
              const SizedBox(width: 4),
              _SafetySlot(onPressed: onSafetyPressed),
            ],
          ],
        ),
      ),
    );
  }
}

class LifeNestDistrictSwitcher extends StatelessWidget {
  final LifeNestDistrict? activeDistrict;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;

  const LifeNestDistrictSwitcher({
    super.key,
    required this.activeDistrict,
    this.onDistrictSelected,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 54,
      width: double.infinity,
      decoration: const BoxDecoration(
        color: Color(0xFFF6F6F2),
        border: Border(
          bottom: BorderSide(color: Color(0xFFE3E6E0)),
        ),
      ),
      child: ListView.separated(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        scrollDirection: Axis.horizontal,
        itemBuilder: (context, index) {
          final district = DistrictRegistry.districts[index];
          return LifeNestDistrictChip(
            district: district,
            selected: district.id == activeDistrict?.id,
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
  final LifeNestDistrict? activeDistrict;
  final LifeNestHandrailDestination selectedDestination;
  final ValueChanged<LifeNestHandrailDestination>? onDestinationSelected;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;
  final VoidCallback? onSafetyPressed;
  final VoidCallback? onSettingsPressed;

  const LifeNestNavigationRail({
    super.key,
    required this.activeDistrict,
    required this.selectedDestination,
    this.onDestinationSelected,
    this.onDistrictSelected,
    this.onSafetyPressed,
    this.onSettingsPressed,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return SafeArea(
      right: false,
      child: Container(
        width: 256,
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(
            right: BorderSide(color: Color(0xFFE3E6E0)),
          ),
        ),
        padding: const EdgeInsets.fromLTRB(14, 18, 14, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const _LifeNestMark(size: 32),
                const SizedBox(width: 10),
                const Expanded(
                  child: Text(
                    'LifeNest',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: 'Georgia',
                      color: Color(0xFF121C17),
                      fontWeight: FontWeight.w700,
                      fontSize: 19,
                      letterSpacing: -0.3,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            LifeNestStatusBadge(
              label: activeDistrict?.label ?? 'LifeNest',
              color: Color(activeDistrict?.primaryColorValue ?? 0xFF0F3D2E),
            ),
            const SizedBox(height: 18),
            for (final destination in LifeNestHandrailDestination.values)
              _RailDestinationTile(
                destination: destination,
                selected: selectedDestination == destination,
                onTap: () => onDestinationSelected?.call(destination),
              ),
            const SizedBox(height: 16),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: Text(
                'Districts',
                style: theme.textTheme.labelMedium?.copyWith(
                  color: const Color(0xFF63736A),
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.3,
                ),
              ),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: ListView.separated(
                itemCount: DistrictRegistry.districts.length,
                separatorBuilder: (context, index) => const SizedBox(height: 4),
                itemBuilder: (context, index) {
                  final district = DistrictRegistry.districts[index];
                  final selected = district.id == activeDistrict?.id;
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
            const Divider(height: 20, color: Color(0xFFE3E6E0)),
            _RailUtilityTile(
              icon: Icons.settings_outlined,
              label: 'Settings',
              onTap: onSettingsPressed,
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
    return SafeArea(
      top: false,
      child: Container(
        height: 70,
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(
            top: BorderSide(color: Color(0xFFE3E6E0)),
          ),
        ),
        child: Row(
          children: [
            for (final destination in LifeNestHandrailDestination.values)
              _HandrailItem(
                destination: destination,
                selected: selectedDestination == destination,
                activeColor: const Color(0xFF0F3D2E),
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
    const brandPine = Color(0xFF0F3D2E);
    final foreground = selected ? brandPine : const Color(0xFF2F3E36);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 42),
          margin: const EdgeInsets.only(bottom: 3),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            color: selected ? const Color(0xFFEBF4F0) : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
          ),
          child: Row(
            children: [
              Icon(icon, size: 20, color: foreground),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: foreground,
                    fontSize: 13.5,
                    fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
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
        borderRadius: BorderRadius.circular(10),
        onTap: locked ? null : onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 38),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
          decoration: BoxDecoration(
            color: selected ? const Color(0xFFF3F8F5) : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: selected ? const Color(0xFFCDE1D6) : Colors.transparent,
            ),
          ),
          child: Row(
            children: [
              Icon(
                locked ? Icons.lock_outline_rounded : Icons.circle,
                size: locked ? 15 : 8,
                color: locked ? const Color(0xFF93A199) : color,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  district.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: locked
                        ? const Color(0xFF63736A)
                        : selected
                        ? const Color(0xFF0F3D2E)
                        : const Color(0xFF2F3E36),
                    fontSize: 13.5,
                    fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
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
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 46),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            color: const Color(0xFFEBF4F0),
            border: Border.all(color: const Color(0xFFCDE1D6)),
            borderRadius: BorderRadius.circular(10),
          ),
          child: const Row(
            children: [
              Icon(
                Icons.health_and_safety_outlined,
                size: 20,
                color: Color(0xFF0F3D2E),
              ),
              SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Safety',
                  style: TextStyle(
                    color: Color(0xFF0F3D2E),
                    fontSize: 13.5,
                    fontWeight: FontWeight.w800,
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
            height: 70,
            child: Stack(
              alignment: Alignment.topCenter,
              children: [
                AnimatedContainer(
                  duration: const Duration(milliseconds: 140),
                  width: selected ? 32 : 0,
                  height: 3,
                  decoration: BoxDecoration(
                    color: activeColor,
                    borderRadius: const BorderRadius.vertical(
                      bottom: Radius.circular(3),
                    ),
                  ),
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
    return IconButton(
      tooltip: tooltip,
      onPressed: onPressed,
      color: const Color(0xFF2F3E36),
      icon: Icon(icon),
    );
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

class _LifeNestMark extends StatelessWidget {
  const _LifeNestMark({this.size = 36});

  final double size;

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      'assets/brand/lifenest-mark.png',
      width: size,
      height: size,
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
        backgroundColor: const Color(0xFFEBF4F0),
        foregroundColor: const Color(0xFF0F3D2E),
        minimumSize: const Size.square(44),
      ),
      icon: const Icon(Icons.health_and_safety_outlined),
    );
  }
}
