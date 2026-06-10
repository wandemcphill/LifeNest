import 'package:flutter/material.dart';

import '../../../core/navigation/lifenest_route_registry.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../../wallet/widgets/balance_card.dart';

enum LifeNestRouteDepthMode {
  launch,
  profile,
  discovery,
  wallet,
  liveSupport,
  commerce,
  settings,
  messages,
  admin,
  policyReview,
  clinicalReview,
}

class LifeNestRouteDepthScreen extends StatelessWidget {
  const LifeNestRouteDepthScreen({
    super.key,
    required this.mode,
    required this.route,
    this.routeLocation,
  });

  final LifeNestRouteDepthMode mode;
  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F7F4),
      appBar: AppBar(
        title: Text(route.screenName),
        backgroundColor: const Color(0xFFF6F7F4),
        foregroundColor: const Color(0xFF17211B),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 18, 18, 32),
          children: [
            _HeroPanel(route: route, mode: mode, routeLocation: routeLocation),
            const SizedBox(height: 16),
            if (mode == LifeNestRouteDepthMode.launch) ...[
              _LaunchSurface(route: route, routeLocation: routeLocation),
            ] else if (mode == LifeNestRouteDepthMode.profile) ...[
              _ProfileSurface(route: route, routeLocation: routeLocation),
            ] else if (mode == LifeNestRouteDepthMode.discovery) ...[
              _DiscoverySurface(route: route, routeLocation: routeLocation),
            ] else if (mode == LifeNestRouteDepthMode.wallet) ...[
              _WalletSurface(route: route, routeLocation: routeLocation),
            ] else if (mode == LifeNestRouteDepthMode.commerce) ...[
              _CommerceSurface(route: route, routeLocation: routeLocation),
            ] else if (mode == LifeNestRouteDepthMode.settings) ...[
              _SettingsSurface(route: route, routeLocation: routeLocation),
            ] else if (mode == LifeNestRouteDepthMode.messages) ...[
              _MessagesSurface(route: route, routeLocation: routeLocation),
            ] else if (mode == LifeNestRouteDepthMode.admin) ...[
              _AdminSurface(route: route, routeLocation: routeLocation),
            ] else if (mode == LifeNestRouteDepthMode.policyReview) ...[
              _PolicyReviewSurface(route: route, routeLocation: routeLocation),
            ] else if (mode == LifeNestRouteDepthMode.clinicalReview) ...[
              _ClinicalReviewSurface(route: route, routeLocation: routeLocation),
            ] else ...[
              _LiveSupportSurface(route: route, routeLocation: routeLocation),
            ],
          ],
        ),
      ),
    );
  }
}

class _HeroPanel extends StatelessWidget {
  const _HeroPanel({
    required this.route,
    required this.mode,
    required this.routeLocation,
  });

  final LifeNestUiRoute route;
  final LifeNestRouteDepthMode mode;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    final tone = _toneForMode(mode);

    return LifeNestSurfaceCard(
      backgroundColor: tone.withValues(alpha: 0.08),
      borderColor: tone.withValues(alpha: 0.24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              LifeNestStatusBadge(
                label: route.screenId,
                icon: Icons.confirmation_number_outlined,
                color: tone,
              ),
              LifeNestStatusBadge(
                label: route.wave,
                icon: Icons.layers_outlined,
                color: tone,
              ),
              if (route.reviewGates.isNotEmpty) ...[
                for (final gate in route.reviewGates)
                  LifeNestStatusBadge(
                    label: gate.label,
                    icon: Icons.lock_outline_rounded,
                    color: const Color(0xFF7F1D1D),
                  ),
              ],
            ],
          ),
          const SizedBox(height: 14),
          Text(
            _headlineForMode(mode),
            style: Theme.of(context).textTheme.headlineMedium?.copyWith(
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            _bodyForMode(mode, route, routeLocation),
            style: Theme.of(context).textTheme.bodyLarge?.copyWith(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
              height: 1.4,
            ),
          ),
        ],
      ),
    );
  }
}

class _LaunchSurface extends StatelessWidget {
  const _LaunchSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Launch readiness',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 8),
          Text(
            'Route ${route.screenId} documents app readiness, maintenance, offline fallback, and session restore entry points.',
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: const [
              _StaticStatusChip(label: 'Session restore'),
              _StaticStatusChip(label: 'Maintenance mode'),
              _StaticStatusChip(label: 'Offline ready'),
            ],
          ),
          const SizedBox(height: 12),
          const _InfoLine(label: 'Launch route', value: '/launch'),
          const _InfoLine(label: 'Auth resume', value: '/auth/sign-in'),
          const _InfoLine(label: 'Route catalog', value: '/routes'),
        ],
      ),
    );
  }
}

class _ProfileSurface extends StatelessWidget {
  const _ProfileSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Profile setup',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 8),
              Text(
                'Route ${route.screenId} keeps profile, district, and trust setup visible in one place.',
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: const [
                  _StaticStatusChip(label: 'Display name'),
                  _StaticStatusChip(label: 'District choice'),
                  _StaticStatusChip(label: 'Optional verification'),
                ],
              ),
              const SizedBox(height: 12),
              const _InfoLine(label: 'Profile route', value: '/profile/setup'),
              const _InfoLine(label: 'District picker', value: '/districts/picker'),
              const _InfoLine(label: 'Privacy consent', value: '/settings/privacy-consent'),
            ],
          ),
        ),
      ],
    );
  }
}

class _DiscoverySurface extends StatelessWidget {
  const _DiscoverySurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const BalanceCard(amount: 'NGN 24,000'),
        const SizedBox(height: 16),
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Discovery surfaces',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _ActionChip(label: 'For You', route: '/feed/home'),
                  _ActionChip(label: 'Following', route: '/feed/following'),
                  _ActionChip(label: 'Highlights', route: '/discovery/highlights'),
                  _ActionChip(label: 'Districts', route: '/districts/vively'),
                ],
              ),
              const SizedBox(height: 14),
              const _GridHeader('Preview feed'),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Morning check-in with LifeNest',
                subtitle: 'Muted clip with captions and state coverage.',
                icon: Icons.play_circle_outline_rounded,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Ask a practitioner: hydration basics',
                subtitle: 'Reviewed article and clinical gating reminders.',
                icon: Icons.article_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'FitCircle form reset',
                subtitle: 'Reduced-motion workout preview.',
                icon: Icons.fitness_center_rounded,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Detail route coverage',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 10),
              _InfoLine(label: 'District detail', value: '/districts/:districtId'),
              _InfoLine(label: 'Topic detail', value: '/topics/:topicId'),
              _InfoLine(label: 'Content detail', value: '/content/:contentId'),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _ActionChip(label: 'District detail', route: '/districts/vively'),
                  _ActionChip(label: 'Topic detail', route: '/topics/healthy-habits'),
                  _ActionChip(label: 'Content detail', route: '/content/preview-001'),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _WalletSurface extends StatelessWidget {
  const _WalletSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const BalanceCard(amount: 'NGN 240,000'),
        const SizedBox(height: 16),
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Wallet depth',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _ActionChip(label: 'Add money', route: '/wallet/add-money'),
                  _ActionChip(
                    label: 'Providers',
                    route: '/wallet/payments/providers',
                  ),
                  _ActionChip(label: 'Status', route: '/wallet/payments/status/payment-001'),
                  _ActionChip(label: 'Transactions', route: '/wallet/transactions/txn-001'),
                  _ActionChip(label: 'Tips', route: '/wallet/tips'),
                  _ActionChip(label: 'Payout review', route: '/wallet/payouts/payout-001/review'),
                ],
              ),
              const SizedBox(height: 14),
              const Text(
                'Support intents',
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 12,
                runSpacing: 12,
                children: const [
                  _SupportIntentChip(label: 'Quick appreciation', amount: 'NGN 1,000'),
                  _SupportIntentChip(label: 'Creator appreciation', amount: 'NGN 2,500'),
                  _SupportIntentChip(label: 'Sustained appreciation', amount: 'NGN 5,000'),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: const [
              Text(
                'Payout and settlement coverage',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              SizedBox(height: 10),
              _InfoLine(label: 'Payout requested', value: 'requested / approved / processing / paid'),
              _InfoLine(label: 'Settlement', value: 'manual and subscription settlement surfaces exist'),
              _InfoLine(label: 'Ledger integrity', value: 'verification and integrity checks are available'),
            ],
          ),
        ),
      ],
    );
  }
}

class _LiveSupportSurface extends StatelessWidget {
  const _LiveSupportSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Live and support depth',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _ActionChip(label: 'Live lobby', route: '/live'),
                  _ActionChip(label: 'Replay library', route: '/replays'),
                  _ActionChip(label: 'Support groups', route: '/support/groups'),
                  _ActionChip(label: 'Crisis support', route: '/support/crisis'),
                  _ActionChip(label: 'Clinician review', route: '/moderation?status=medical_escalated'),
                  _ActionChip(label: 'Crisis handoff', route: '/moderation?status=crisis_escalated'),
                  _ActionChip(label: 'Media quarantine', route: '/moderation?status=in_review'),
                ],
              ),
              const SizedBox(height: 14),
              const _PreviewCard(
                title: 'Live room host',
                subtitle: 'Host controls, moderation, and room start actions.',
                icon: Icons.live_tv_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Request to speak',
                subtitle: 'Guest request state and response copy.',
                icon: Icons.mic_none_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Replay processing',
                subtitle: 'Processing, locked, and detail states for room replays.',
                icon: Icons.video_library_outlined,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: const [
              Text(
                'Support and moderation coverage',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              SizedBox(height: 10),
              _InfoLine(label: 'Support group detail', value: '/support/groups/:groupId'),
              _InfoLine(label: 'Anonymous thread', value: '/support/threads/:threadId/anonymous'),
              _InfoLine(label: 'Support live session', value: '/support/groups/:groupId/live'),
              _InfoLine(label: 'Moderator queue', value: '/support/moderation'),
              _InfoLine(label: 'Clinician review queue', value: '/moderation?status=medical_escalated'),
              _InfoLine(label: 'Crisis handoff queue', value: '/moderation?status=crisis_escalated'),
              _InfoLine(label: 'Media quarantine', value: '/moderation?status=in_review'),
              _InfoLine(label: 'Replay detail', value: '/replays/:replayId'),
              _InfoLine(label: 'Replay locked/processing', value: '/replays/:replayId/locked and /processing'),
            ],
          ),
        ),
      ],
    );
  }
}

class _CommerceSurface extends StatelessWidget {
  const _CommerceSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Commerce depth',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _ActionChip(label: 'Creator content', route: '/creator/content'),
                  _ActionChip(label: 'Scheduling', route: '/creator/scheduling'),
                  _ActionChip(label: 'Storefronts', route: '/storefronts'),
                  _ActionChip(label: 'Catalog', route: '/storefronts/demo/catalog'),
                  _ActionChip(label: 'Cart', route: '/cart'),
                  _ActionChip(label: 'Checkout', route: '/checkout'),
                  _ActionChip(label: 'Order status', route: '/orders/order-001/status'),
                ],
              ),
              const SizedBox(height: 14),
              const _PreviewCard(
                title: 'Creator content manager',
                subtitle: 'Drafts, moderation status, and publication checks.',
                icon: Icons.video_library_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Cart and checkout',
                subtitle: 'Inventory, payment provider choice, and order tracking.',
                icon: Icons.shopping_cart_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Order status',
                subtitle: 'Pending, paid, shipped, and cancelled tracking states.',
                icon: Icons.local_shipping_outlined,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: const [
              Text(
                'Commerce route coverage',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              SizedBox(height: 10),
              _InfoLine(label: 'Content manager', value: '/creator/content'),
              _InfoLine(label: 'Scheduling', value: '/creator/scheduling'),
              _InfoLine(label: 'Storefront directory', value: '/storefronts'),
              _InfoLine(label: 'Storefront catalog', value: '/storefronts/:storefrontId/catalog'),
              _InfoLine(label: 'Cart', value: '/cart'),
              _InfoLine(label: 'Checkout', value: '/checkout'),
              _InfoLine(label: 'Order status', value: '/orders/:orderId/status'),
            ],
          ),
        ),
      ],
    );
  }
}

class _SettingsSurface extends StatelessWidget {
  const _SettingsSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Settings depth',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _ActionChip(label: 'Settings home', route: '/settings'),
                  _ActionChip(
                    label: 'Privacy and consent',
                    route: '/settings/privacy-consent',
                  ),
                  _ActionChip(
                    label: 'Guardian consent',
                    route: '/settings/parent-guardian-consent',
                  ),
                ],
              ),
              const SizedBox(height: 14),
              const _PreviewCard(
                title: 'Privacy controls',
                subtitle: 'Data visibility, permissions, and consent toggles.',
                icon: Icons.privacy_tip_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Account preferences',
                subtitle: 'Profile, notifications, and district preferences.',
                icon: Icons.tune_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Guardian consent handoff',
                subtitle: 'Parent/guardian approval stays explicit and visible.',
                icon: Icons.family_restroom_outlined,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: const [
              Text(
                'Settings route coverage',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              SizedBox(height: 10),
              _InfoLine(label: 'Privacy and consent', value: '/settings/privacy-consent'),
              _InfoLine(label: 'Guardian consent', value: '/settings/parent-guardian-consent'),
            ],
          ),
        ),
      ],
    );
  }
}

class _MessagesSurface extends StatelessWidget {
  const _MessagesSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Direct messages',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 8),
              Text(
                'Route ${route.screenId} stays visible as a local inbox preview until thread sync and delivery policy are expanded.',
              ),
              const SizedBox(height: 12),
              const _MessageRow(
                sender: 'Clinic coordinator',
                preview: 'Your consultation room is ready when you arrive.',
                status: 'Unread',
                icon: Icons.local_hospital_outlined,
              ),
              const SizedBox(height: 10),
              const _MessageRow(
                sender: 'Creator support',
                preview: 'Your payout review has a new status note.',
                status: 'High priority',
                icon: Icons.workspace_premium_outlined,
              ),
              const SizedBox(height: 10),
              const _MessageRow(
                sender: 'System',
                preview: 'Profile and privacy settings were updated.',
                status: 'Read',
                icon: Icons.settings_outlined,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: const [
              Text(
                'Message route coverage',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              SizedBox(height: 10),
              _InfoLine(label: 'Direct messages', value: '/messages'),
              _InfoLine(label: 'Notification inbox', value: '/notifications'),
            ],
          ),
        ),
      ],
    );
  }
}

class _AdminSurface extends StatelessWidget {
  const _AdminSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Admin dashboard',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 8),
              Text(
                'Route ${route.screenId} exposes the operational surfaces that already exist in the app: moderation, analytics, wallets, and support.',
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _ActionChip(label: 'Analytics', route: '/analytics'),
                  _ActionChip(label: 'Moderation', route: '/moderation/cases/case-001'),
                  _ActionChip(label: 'Support queue', route: '/support/moderation'),
                  _ActionChip(label: 'Wallets', route: '/wallet'),
                  _ActionChip(label: 'Clinician review', route: '/moderation?status=medical_escalated'),
                  _ActionChip(label: 'Crisis handoff', route: '/moderation?status=crisis_escalated'),
                  _ActionChip(label: 'Media quarantine', route: '/moderation?status=in_review'),
                ],
              ),
              const SizedBox(height: 14),
              const _PreviewCard(
                title: 'Moderation queue',
                subtitle: 'Review, case triage, and escalation status.',
                icon: Icons.flag_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Operational metrics',
                subtitle: 'Queue health, outbox, and wallet reconciliation overview.',
                icon: Icons.monitor_heart_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Incident follow-up',
                subtitle: 'Admin copy for trust and support escalation workflows.',
                icon: Icons.rule_outlined,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: const [
              Text(
                'Admin route coverage',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              SizedBox(height: 10),
              _InfoLine(label: 'Admin dashboard', value: '/admin'),
              _InfoLine(label: 'Analytics overview', value: '/analytics'),
              _InfoLine(label: 'Moderation cases', value: '/moderation/cases/:caseId'),
              _InfoLine(label: 'Clinician review queue', value: '/moderation?status=medical_escalated'),
              _InfoLine(label: 'Crisis handoff queue', value: '/moderation?status=crisis_escalated'),
              _InfoLine(label: 'Media quarantine', value: '/moderation?status=in_review'),
            ],
          ),
        ),
      ],
    );
  }
}

class _PolicyReviewSurface extends StatelessWidget {
  const _PolicyReviewSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    final gates = route.reviewGates.map((gate) => gate.label).join(', ');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Policy review locked surface',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 8),
              Text(
                'Route ${route.screenId} is visible for navigation, but sensitive actions stay locked until $gates approval is recorded.',
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final gate in route.reviewGates)
                    _StaticStatusChip(label: gate.label),
                ],
              ),
              const SizedBox(height: 12),
              const _InfoLine(label: 'Route', value: 'Locked policy review surface'),
              _InfoLine(label: 'Path', value: route.path),
              const _InfoLine(label: 'Action state', value: 'Disabled until approval'),
            ],
          ),
        ),
      ],
    );
  }
}

class _ClinicalReviewSurface extends StatelessWidget {
  const _ClinicalReviewSurface({required this.route, required this.routeLocation});

  final LifeNestUiRoute route;
  final String? routeLocation;

  @override
  Widget build(BuildContext context) {
    final gates = route.reviewGates.map((gate) => gate.label).join(', ');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LifeNestSurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Clinical review locked surface',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 8),
              Text(
                'Route ${route.screenId} shows clinical metadata only; $gates approval is required before any production path can activate.',
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final gate in route.reviewGates)
                    _StaticStatusChip(label: gate.label),
                ],
              ),
              const SizedBox(height: 12),
              const _PreviewCard(
                title: 'Clinical metadata only',
                subtitle: 'No diagnostic, prescribing, or facility write actions enabled.',
                icon: Icons.medical_services_outlined,
              ),
              const SizedBox(height: 10),
              const _PreviewCard(
                title: 'Review queue entry points',
                subtitle: 'Clinician review, crisis handoff, and media quarantine stay visible for launch ops.',
                icon: Icons.rule_outlined,
              ),
              const SizedBox(height: 10),
              _InfoLine(label: 'Path', value: route.path),
              const _InfoLine(label: 'Action state', value: 'Disabled until approval'),
            ],
          ),
        ),
      ],
    );
  }
}

class _ActionChip extends StatelessWidget {
  const _ActionChip({required this.label, required this.route});

  final String label;
  final String route;

  @override
  Widget build(BuildContext context) {
    return FilledButton.tonalIcon(
      onPressed: () => Navigator.of(context).pushNamed(route),
      icon: const Icon(Icons.open_in_new_rounded),
      label: Text(label),
    );
  }
}

class _StaticStatusChip extends StatelessWidget {
  const _StaticStatusChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: const Color(0xFFF3F4F6),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: const Color(0xFFD1D5DB)),
      ),
      child: Text(
        label,
        style: const TextStyle(fontWeight: FontWeight.w700),
      ),
    );
  }
}

class _PreviewCard extends StatelessWidget {
  const _PreviewCard({
    required this.title,
    required this.subtitle,
    required this.icon,
  });

  final String title;
  final String subtitle;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(14),
      backgroundColor: const Color(0xFFF8FAF6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: const Color(0xFF1A5F7A),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(icon, color: Colors.white, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  style: TextStyle(color: Colors.black.withValues(alpha: 0.68)),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _InfoLine extends StatelessWidget {
  const _InfoLine({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 150,
            child: Text(
              label,
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
          Expanded(child: Text(value)),
        ],
      ),
    );
  }
}

class _GridHeader extends StatelessWidget {
  const _GridHeader(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Text(
      label,
      style: Theme.of(context).textTheme.titleMedium?.copyWith(
        fontWeight: FontWeight.w900,
      ),
    );
  }
}

class _SupportIntentChip extends StatelessWidget {
  const _SupportIntentChip({required this.label, required this.amount});

  final String label;
  final String amount;

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(minWidth: 160),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFEAF7EF),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFBFDCC8)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.volunteer_activism_outlined, size: 20),
          const SizedBox(height: 8),
          Text(label, style: const TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          Text(amount),
        ],
      ),
    );
  }
}

class _MessageRow extends StatelessWidget {
  const _MessageRow({
    required this.sender,
    required this.preview,
    required this.status,
    required this.icon,
  });

  final String sender;
  final String preview;
  final String status;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(14),
      backgroundColor: const Color(0xFFF8FAF6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(
              color: const Color(0xFF0F766E),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(icon, color: Colors.white, size: 18),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  sender,
                  style: const TextStyle(fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 4),
                Text(preview),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Text(
            status,
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        ],
      ),
    );
  }
}

Color _toneForMode(LifeNestRouteDepthMode mode) {
  return switch (mode) {
    LifeNestRouteDepthMode.launch => const Color(0xFF155E75),
    LifeNestRouteDepthMode.profile => const Color(0xFF0F766E),
    LifeNestRouteDepthMode.discovery => const Color(0xFF1A5F7A),
    LifeNestRouteDepthMode.wallet => const Color(0xFF745706),
    LifeNestRouteDepthMode.liveSupport => const Color(0xFF7C3AED),
    LifeNestRouteDepthMode.commerce => const Color(0xFF0F766E),
    LifeNestRouteDepthMode.settings => const Color(0xFF4C1D95),
    LifeNestRouteDepthMode.messages => const Color(0xFF0F766E),
    LifeNestRouteDepthMode.admin => const Color(0xFF991B1B),
    LifeNestRouteDepthMode.policyReview => const Color(0xFFB45309),
    LifeNestRouteDepthMode.clinicalReview => const Color(0xFF0F766E),
  };
}

String _headlineForMode(LifeNestRouteDepthMode mode) {
  return switch (mode) {
    LifeNestRouteDepthMode.launch => 'Launch readiness',
    LifeNestRouteDepthMode.profile => 'Profile setup',
    LifeNestRouteDepthMode.discovery => 'Discovery and feed depth',
    LifeNestRouteDepthMode.wallet => 'Wallet and payout depth',
    LifeNestRouteDepthMode.liveSupport => 'Live and support depth',
    LifeNestRouteDepthMode.commerce => 'Commerce depth',
    LifeNestRouteDepthMode.settings => 'Settings depth',
    LifeNestRouteDepthMode.messages => 'Messages depth',
    LifeNestRouteDepthMode.admin => 'Admin depth',
    LifeNestRouteDepthMode.policyReview => 'Policy review depth',
    LifeNestRouteDepthMode.clinicalReview => 'Clinical review depth',
  };
}

String _bodyForMode(
  LifeNestRouteDepthMode mode,
  LifeNestUiRoute route,
  String? routeLocation,
) {
  final location = routeLocation ?? route.path;
  return switch (mode) {
    LifeNestRouteDepthMode.launch =>
      'Route ${route.screenId} keeps the launch surface visible for session restore and maintenance states. Current location: $location.',
    LifeNestRouteDepthMode.profile =>
      'Route ${route.screenId} keeps profile setup and district choice visible. Current location: $location.',
    LifeNestRouteDepthMode.discovery =>
      'Route ${route.screenId} keeps discovery surfaces concrete for feed, detail, and content paths. Current location: $location.',
    LifeNestRouteDepthMode.wallet =>
      'Route ${route.screenId} keeps wallet and payout paths concrete with balance, provider choice, status, and payout review surfaces. Current location: $location.',
    LifeNestRouteDepthMode.liveSupport =>
      'Route ${route.screenId} keeps live, replay, and support paths concrete so room, moderation, and crisis entry points are visible. Current location: $location.',
    LifeNestRouteDepthMode.commerce =>
      'Route ${route.screenId} keeps creator commerce, storefront, cart, checkout, and order paths concrete. Current location: $location.',
    LifeNestRouteDepthMode.settings =>
      'Route ${route.screenId} keeps privacy, consent, and account settings visible. Current location: $location.',
    LifeNestRouteDepthMode.messages =>
      'Route ${route.screenId} keeps direct message and inbox surfaces visible. Current location: $location.',
    LifeNestRouteDepthMode.admin =>
      'Route ${route.screenId} keeps admin, moderation, and analytics surfaces visible. Current location: $location.',
    LifeNestRouteDepthMode.policyReview =>
      'Route ${route.screenId} keeps sensitive policy review visible while actions remain locked. Current location: $location.',
    LifeNestRouteDepthMode.clinicalReview =>
      'Route ${route.screenId} keeps clinical review metadata visible while production actions remain locked. Current location: $location.',
  };
}
