// Preview-only hub. Routed screens use the registry and dispatcher, not this hub.
// See lib/features/preview/PREVIEW_ONLY.md.
import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/navigation/lifenest_route_dispatcher.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../../onboarding/ui/account_onboarding_shell.dart';

class WavePreviewHub extends StatelessWidget {
  final LifeNestDistrict activeDistrict;

  const WavePreviewHub({super.key, required this.activeDistrict});

  @override
  Widget build(BuildContext context) {
    final color = Color(activeDistrict.primaryColorValue);

    return DefaultTabController(
      length: 5,
      child: Column(
        children: [
          Material(
            color: Theme.of(context).colorScheme.surface,
            child: TabBar(
              isScrollable: true,
              labelColor: color,
              indicatorColor: color,
              tabs: const [
                Tab(
                  key: ValueKey('wave-preview-routes-tab'),
                  text: 'Screen Map',
                  icon: Icon(Icons.route_outlined),
                ),
                Tab(
                  key: ValueKey('wave-preview-account-tab'),
                  text: 'Account',
                  icon: Icon(Icons.login_rounded),
                ),
                Tab(
                  key: ValueKey('wave-preview-commerce-tab'),
                  text: 'Creator & Commerce',
                  icon: Icon(Icons.storefront_outlined),
                ),
                Tab(
                  key: ValueKey('wave-preview-healthcare-tab'),
                  text: 'Healthcare',
                  icon: Icon(Icons.medical_services_outlined),
                ),
                Tab(
                  key: ValueKey('wave-preview-operations-tab'),
                  text: 'Operations',
                  icon: Icon(Icons.admin_panel_settings_outlined),
                ),
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              children: [
                const LifeNestRouteCatalog(),
                const Wave1AccountOnboardingShell.accountFlow(),
                _WaveSummarySurface(
                  title: 'Wave 4 Creator and Commerce',
                  summary:
                      'Creator dashboard, analytics, room rental, wallet, appreciation, payouts, subscriptions, storefronts, products, cart, and checkout.',
                  status: 'Implemented as feature shell',
                  icon: Icons.storefront_outlined,
                  color: Color(0xFF0F766E),
                  cards: [
                    _WaveSummaryCardData(
                      title: 'Creator revenue',
                      body: 'Dashboard, analytics, wallet, KYC, and payouts.',
                      icon: Icons.analytics_outlined,
                    ),
                    _WaveSummaryCardData(
                      title: 'Appreciation',
                      body: 'Appreciation flow with Korapay/Paystack rails.',
                      icon: Icons.volunteer_activism_outlined,
                    ),
                    _WaveSummaryCardData(
                      title: 'Store and checkout',
                      body:
                          'Product listing, cart, checkout, and payment states.',
                      icon: Icons.shopping_bag_outlined,
                    ),
                  ],
                ),
                _WaveSummarySurface(
                  title: 'Wave 5 Healthcare',
                  summary:
                      'MedSphere, consultations, facilities, prescription detail with Nest cancel, and clinician video lobby/session.',
                  status: 'Unlocked care surfaces',
                  icon: Icons.medical_services_outlined,
                  color: Color(0xFF1A5F7A),
                  cards: [
                    _WaveSummaryCardData(
                      title: 'Provider discovery',
                      body:
                          'Practitioner, hospital, pharmacy, and lab directories.',
                      icon: Icons.travel_explore_outlined,
                    ),
                    _WaveSummaryCardData(
                      title: 'Consultation + video',
                      body:
                          'Book/detail flows and media-token video session chrome.',
                      icon: Icons.video_call_outlined,
                    ),
                    _WaveSummaryCardData(
                      title: 'Prescription lifecycle',
                      body:
                          'Detail via list scan; cancel uses the Nest cancel contract.',
                      icon: Icons.medication_outlined,
                    ),
                  ],
                ),
                _WaveSummarySurface(
                  title: 'Wave 6 Operations and Profile',
                  summary:
                      'Moderation, notifications, profile, DMs, saved library, creator tools, appeals, parent settings, and dashboards.',
                  status: 'Unlocked member and operator shells',
                  icon: Icons.admin_panel_settings_outlined,
                  color: Color(0xFF7C3AED),
                  cards: [
                    _WaveSummaryCardData(
                      title: 'Operations desk',
                      body: 'Moderation, appeals, admin, and operator shells.',
                      icon: Icons.shield_outlined,
                    ),
                    _WaveSummaryCardData(
                      title: 'Profile tools',
                      body: 'Notifications, settings, DMs, and saved library.',
                      icon: Icons.person_outline_rounded,
                    ),
                    _WaveSummaryCardData(
                      title: 'Parent and guardian settings',
                      body:
                          'Non-blocking NextGen parent/guardian settings are unlocked.',
                      icon: Icons.family_restroom_outlined,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _WaveSummarySurface extends StatelessWidget {
  final String title;
  final String summary;
  final String status;
  final IconData icon;
  final Color color;
  final List<_WaveSummaryCardData> cards;

  const _WaveSummarySurface({
    required this.title,
    required this.summary,
    required this.status,
    required this.icon,
    required this.color,
    required this.cards,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 112),
      children: [
        LifeNestSurfaceCard(
          backgroundColor: color.withValues(alpha: 0.08),
          borderColor: color.withValues(alpha: 0.24),
          child: Row(
            children: [
              Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(
                  color: color,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(icon, color: Colors.white),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: theme.textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      summary,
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
        const SizedBox(height: 14),
        LifeNestStatusBadge(
          label: status,
          icon: Icons.check_circle_outline_rounded,
          color: color,
        ),
        const SizedBox(height: 16),
        for (final card in cards) ...[
          LifeNestSurfaceCard(
            child: Row(
              children: [
                Icon(card.icon, color: color),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        card.title,
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        card.body,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class _WaveSummaryCardData {
  final String title;
  final String body;
  final IconData icon;

  const _WaveSummaryCardData({
    required this.title,
    required this.body,
    required this.icon,
  });
}
