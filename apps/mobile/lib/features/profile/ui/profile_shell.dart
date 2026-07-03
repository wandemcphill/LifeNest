import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/config/lifenest_imagery.dart';
import '../../../core/providers/lifenest_providers.dart';
import '../../../core/widgets/lifenest_network_image.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../../auth/data/auth_repository.dart';

/// The signed-in member's profile: identity, wellness stats, and quick actions.
/// Replaces the developer screen-map that previously sat on the Profile tab.
class ProfileShell extends StatefulWidget {
  const ProfileShell({
    super.key,
    required this.providers,
    required this.activeDistrict,
    this.onSignedOut,
  });

  final LifeNestProviders providers;
  final LifeNestDistrict activeDistrict;
  final VoidCallback? onSignedOut;

  @override
  State<ProfileShell> createState() => _ProfileShellState();
}

class _ProfileShellState extends State<ProfileShell> {
  LifeNestAuthSession? _session;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _loadSession();
  }

  Future<void> _loadSession() async {
    final controller = widget.providers.read(
      widget.providers.authSessionController,
    );
    final session = await controller.sessionStore.read();
    if (!mounted) return;
    setState(() {
      _session = session;
      _loading = false;
    });
  }

  Future<void> _signOut() async {
    final controller = widget.providers.read(
      widget.providers.authSessionController,
    );
    await widget.providers.clearRealtimeSession();
    await controller.logout();
    widget.onSignedOut?.call();
  }

  String _roleLabel(String role) {
    switch (role) {
      case 'creator':
        return 'Creator';
      case 'doctor':
        return 'Verified doctor';
      case 'pharmacist':
        return 'Pharmacy partner';
      case 'admin':
      case 'moderator':
        return 'LifeNest team';
      default:
        return 'Member';
    }
  }

  String _initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+'));
    if (parts.isEmpty || parts.first.isEmpty) return 'LN';
    if (parts.length == 1) return parts.first.characters.first.toUpperCase();
    return (parts.first.characters.first + parts.last.characters.first)
        .toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final accent = Color(widget.activeDistrict.primaryColorValue);
    final user = _session?.user;

    return SafeArea(
      top: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 112),
        children: [
          _ProfileHeader(
            accent: accent,
            initials: user == null ? 'LN' : _initials(user.fullName),
            name: user?.fullName ?? 'Welcome to LifeNest',
            email: user?.email ?? (_loading ? 'Loading your profile…' : 'Not signed in'),
            roleLabel: user == null ? 'Guest' : _roleLabel(user.role),
            verified: user?.verified ?? false,
          ),
          const SizedBox(height: 16),
          if (user != null) ...[
            Row(
              children: [
                Expanded(
                  child: LifeNestStatCard(
                    label: 'Continuity score',
                    value: '${user.continuityScore}',
                    icon: Icons.shield_moon_outlined,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: LifeNestStatCard(
                    label: 'Home district',
                    value: widget.activeDistrict.label,
                    icon: Icons.place_outlined,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
          ],
          const Text(
            'Your space',
            style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 12),
          _ActionTile(
            icon: Icons.enhanced_encryption_outlined,
            title: 'Health Vault',
            subtitle: 'Private saves, reports, AI notes, and milestones',
            onTap: () => _open('/health-vault'),
          ),
          _ActionTile(
            icon: Icons.bookmark_border_rounded,
            title: 'Saved',
            subtitle: 'Posts, courses, and rooms you saved for later',
            onTap: () => _open('/library'),
          ),
          _ActionTile(
            icon: Icons.account_balance_wallet_outlined,
            title: 'Wallet & coins',
            subtitle: 'Balance, tips received, and withdrawals',
            onTap: () => _open('/wallet'),
          ),
          _ActionTile(
            icon: Icons.medical_services_outlined,
            title: 'My consultations',
            subtitle: 'Upcoming visits, prescriptions, and follow-ups',
            onTap: () => _open('/consultations'),
          ),
          _ActionTile(
            icon: Icons.settings_outlined,
            title: 'Settings',
            subtitle: 'Account, privacy, notifications, and security',
            onTap: () => _open('/settings'),
          ),
          const SizedBox(height: 12),
          LifeNestButton(
            label: user == null ? 'Sign in' : 'Sign out',
            icon: user == null ? Icons.login_rounded : Icons.logout_rounded,
            tone: user == null
                ? LifeNestButtonTone.primary
                : LifeNestButtonTone.danger,
            onPressed: user == null ? () => _open('/auth') : _signOut,
          ),
        ],
      ),
    );
  }

  void _open(String route) {
    Navigator.of(context).pushNamed(route);
  }
}

class _ProfileHeader extends StatelessWidget {
  const _ProfileHeader({
    required this.accent,
    required this.initials,
    required this.name,
    required this.email,
    required this.roleLabel,
    required this.verified,
  });

  final Color accent;
  final String initials;
  final String name;
  final String email;
  final String roleLabel;
  final bool verified;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      padding: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: const BorderRadius.vertical(top: Radius.circular(12)),
            child: SizedBox(
              height: 120,
              width: double.infinity,
              child: LifeNestNetworkImage(
                imageUrl: LifeNestImagery.womensWellness,
                fallbackColor: accent,
                fallbackIcon: Icons.spa_outlined,
              ),
            ),
          ),
          Transform.translate(
            offset: const Offset(20, -32),
            child: CircleAvatar(
              radius: 36,
              backgroundColor: accent,
              child: Text(
                initials,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 24,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        name,
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w900,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (verified) ...[
                      const SizedBox(width: 8),
                      const LifeNestVerifiedBadge(),
                    ],
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  email,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 10),
                LifeNestStatusBadge(label: roleLabel, color: accent),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: LifeNestSurfaceCard(
        onTap: onTap,
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: theme.colorScheme.surfaceContainerHighest,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Icon(icon, color: theme.colorScheme.onSurface),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    subtitle,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded),
          ],
        ),
      ),
    );
  }
}
