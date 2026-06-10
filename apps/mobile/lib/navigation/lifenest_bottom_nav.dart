import 'package:flutter/material.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_spacing_tokens.dart';

import '../core/config/lifenest_district_theme.dart';

class LifeNestBottomNav extends StatelessWidget {
  final int currentIndex;
  final ValueChanged<int> onTabChanged;

  const LifeNestBottomNav({
    super.key,
    required this.currentIndex,
    required this.onTabChanged,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final district = context.lifeNestDistrictTheme;

    return Container(
      decoration: BoxDecoration(
        color: LifeNestColors.surface,
        border: Border(
          top: BorderSide(
            color: LifeNestColors.ink100,
            width: 0.5,
          ),
        ),
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: LifeNestSpace.bottomNavHeight,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: [
              _NavItem(
                icon: Icons.home_rounded,
                label: 'Home',
                isActive: currentIndex == 0,
                onTap: () => onTabChanged(0),
                activeColor: LifeNestColors.ember,
              ),
              _NavItem(
                icon: Icons.explore_rounded,
                label: 'Discover',
                isActive: currentIndex == 1,
                onTap: () => onTabChanged(1),
                activeColor: district.primary,
              ),
              // Raised center NestReel button
              _RaisedNavItem(
                icon: Icons.play_circle_rounded,
                label: 'Create',
                isActive: currentIndex == 2,
                onTap: () => onTabChanged(2),
              ),
              _NavItem(
                icon: Icons.wallet_rounded,
                label: 'Wallet',
                isActive: currentIndex == 3,
                onTap: () => onTabChanged(3),
                activeColor: district.primary,
              ),
              _NavItem(
                icon: Icons.person_rounded,
                label: 'You',
                isActive: currentIndex == 4,
                onTap: () => onTabChanged(4),
                activeColor: district.primary,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool isActive;
  final VoidCallback onTap;
  final Color activeColor;

  const _NavItem({
    required this.icon,
    required this.label,
    required this.isActive,
    required this.onTap,
    required this.activeColor,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            icon,
            size: 24,
            color: isActive ? activeColor : LifeNestColors.ink400,
          ),
          const SizedBox(height: 4),
          Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: isActive ? activeColor : LifeNestColors.ink400,
            ),
          ),
        ],
      ),
    );
  }
}

class _RaisedNavItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool isActive;
  final VoidCallback onTap;

  const _RaisedNavItem({
    required this.icon,
    required this.label,
    required this.isActive,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Transform.translate(
      offset: const Offset(0, -24),
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          width: 56,
          height: 56,
          decoration: BoxDecoration(
            color: LifeNestColors.ember,
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(
                color: LifeNestColors.ember.withOpacity(0.3),
                blurRadius: 12,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Icon(
            icon,
            size: 28,
            color: LifeNestColors.onEmber,
          ),
        ),
      ),
    );
  }
}
