import 'package:flutter/material.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/provider_marketplace_repository.dart';

class HealthcareProviderMarketplaceScreen extends StatefulWidget {
  const HealthcareProviderMarketplaceScreen({
    super.key,
    this.repository,
    this.professionalId = '',
    this.initialSnapshot,
  });

  final HealthcareProviderMarketplaceRepository? repository;
  final String professionalId;
  final HealthcareProviderMarketplaceSnapshot? initialSnapshot;

  @override
  State<HealthcareProviderMarketplaceScreen> createState() =>
      _HealthcareProviderMarketplaceScreenState();
}

class _HealthcareProviderMarketplaceScreenState
    extends State<HealthcareProviderMarketplaceScreen> {
  int _tabIndex = 0;
  Future<HealthcareProviderMarketplaceSnapshot>? _snapshotFuture;

  static const _tabs = <_ProviderWorkspaceTab>[
    _ProviderWorkspaceTab(
      label: 'Onboarding',
      icon: Icons.assignment_ind_outlined,
    ),
    _ProviderWorkspaceTab(
      label: 'Credentials',
      icon: Icons.verified_user_outlined,
    ),
    _ProviderWorkspaceTab(
      label: 'Availability',
      icon: Icons.calendar_month_outlined,
    ),
    _ProviderWorkspaceTab(label: 'Dashboard', icon: Icons.insights_outlined),
  ];

  @override
  void initState() {
    super.initState();
    _snapshotFuture = _loadSnapshot();
  }

  @override
  void didUpdateWidget(HealthcareProviderMarketplaceScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.professionalId != widget.professionalId ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshotFuture = _loadSnapshot();
    }
  }

  bool get _missingProfessional => widget.professionalId.trim().isEmpty;

  Future<HealthcareProviderMarketplaceSnapshot>? _loadSnapshot() {
    if (_missingProfessional) {
      return null;
    }
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }

    return repository.loadWorkspace(widget.professionalId);
  }

  void _retry() {
    setState(() {
      _snapshotFuture = _loadSnapshot();
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_missingProfessional) {
      return Scaffold(
        backgroundColor: const Color(0xFFF8FAF7),
        appBar: AppBar(title: const Text('Provider workspace')),
        body: const SafeArea(
          child: Padding(
            padding: EdgeInsets.all(18),
            child: LifeNestStatePanel(
              icon: Icons.medical_services_outlined,
              title: 'Provider workspace unavailable',
              body:
                  'This workspace opens from a professional profile. No demo workspace is loaded.',
            ),
          ),
        ),
      );
    }

    final snapshotFuture = _snapshotFuture;
    if (snapshotFuture == null) {
      return _ProviderWorkspaceScaffold(
        snapshot:
            widget.initialSnapshot ??
            HealthcareProviderMarketplaceSnapshot.fallback(),
        loadState: _ProviderWorkspaceLoadState.fallback,
        tabIndex: _tabIndex,
        onTabSelected: (index) => setState(() => _tabIndex = index),
      );
    }

    return FutureBuilder<HealthcareProviderMarketplaceSnapshot>(
      future: snapshotFuture,
      builder: (context, snapshot) {
        final data = snapshot.data ?? widget.initialSnapshot;
        final loading = snapshot.connectionState != ConnectionState.done;
        final hasError = snapshot.hasError;
        final loadState = hasError
            ? _ProviderWorkspaceLoadState.error
            : loading
            ? _ProviderWorkspaceLoadState.loading
            : _ProviderWorkspaceLoadState.success;

        return _ProviderWorkspaceScaffold(
          snapshot: data,
          loadState: loadState,
          onRetry: _retry,
          tabIndex: _tabIndex,
          onTabSelected: (index) => setState(() => _tabIndex = index),
        );
      },
    );
  }
}

class _ProviderWorkspaceScaffold extends StatelessWidget {
  const _ProviderWorkspaceScaffold({
    required this.loadState,
    required this.tabIndex,
    required this.onTabSelected,
    this.snapshot,
    this.onRetry,
  });

  final HealthcareProviderMarketplaceSnapshot? snapshot;
  final _ProviderWorkspaceLoadState loadState;
  final int tabIndex;
  final ValueChanged<int> onTabSelected;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      appBar: AppBar(title: const Text('Provider workspace')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 18, 18, 36),
          children: [
            Text(
              'Healthcare provider profile',
              style: theme.textTheme.headlineSmall?.copyWith(
                color: const Color(0xFF10201D),
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Profile, credentials, availability, trust, and discovery readiness.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF5F6F69),
                height: 1.35,
              ),
            ),
            if (loadState != _ProviderWorkspaceLoadState.fallback &&
                snapshot != null) ...[
              const SizedBox(height: 14),
              _WorkspaceStateBanner(
                loadState: loadState,
                snapshot: snapshot,
                onRetry: onRetry,
              ),
            ],
            const SizedBox(height: 16),
            if (snapshot == null)
              _BlockingState(loadState: loadState, onRetry: onRetry)
            else ...[
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (
                    var index = 0;
                    index <
                        _HealthcareProviderMarketplaceScreenState._tabs.length;
                    index++
                  )
                    ChoiceChip(
                      selected: tabIndex == index,
                      avatar: Icon(
                        _HealthcareProviderMarketplaceScreenState
                            ._tabs[index]
                            .icon,
                        size: 18,
                      ),
                      label: Text(
                        _HealthcareProviderMarketplaceScreenState
                            ._tabs[index]
                            .label,
                      ),
                      onSelected: (_) => onTabSelected(index),
                    ),
                ],
              ),
              const SizedBox(height: 16),
              IndexedStack(
                index: tabIndex,
                children: [
                  _ProviderOnboardingPanel(snapshot: snapshot!),
                  _CredentialPanel(profile: snapshot!.profile),
                  _AvailabilityPanel(snapshot: snapshot!),
                  _ProviderDashboardPanel(snapshot: snapshot!),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _WorkspaceStateBanner extends StatelessWidget {
  const _WorkspaceStateBanner({
    required this.loadState,
    this.snapshot,
    this.onRetry,
  });

  final _ProviderWorkspaceLoadState loadState;
  final HealthcareProviderMarketplaceSnapshot? snapshot;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return switch (loadState) {
      _ProviderWorkspaceLoadState.loading => const LifeNestStatePanel(
        icon: Icons.sync_outlined,
        title: 'Loading provider workspace',
        body:
            'Checking profile, taxonomy, credentials, and availability readiness.',
      ),
      _ProviderWorkspaceLoadState.error => LifeNestStatePanel.error(
        title: 'Unable to load provider workspace',
        body:
            'Provider workspace needs the healthcare marketplace API. Try again when the connection is ready.',
        onAction: onRetry,
      ),
      _ProviderWorkspaceLoadState.success => LifeNestSurfaceCard(
        backgroundColor: const Color(0xFFEFF6F3),
        borderColor: const Color(0xFFCFE7DD),
        child: Row(
          children: [
            const Icon(Icons.cloud_done_outlined, color: Color(0xFF0F766E)),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Workspace synced',
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  color: const Color(0xFF10201D),
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
            LifeNestStatusBadge(
              label: snapshot?.profile.verificationStatus ?? 'loaded',
              icon: Icons.verified_user_outlined,
              color: const Color(0xFF0F766E),
            ),
          ],
        ),
      ),
      _ProviderWorkspaceLoadState.fallback => const SizedBox.shrink(),
    };
  }
}

class _BlockingState extends StatelessWidget {
  const _BlockingState({required this.loadState, this.onRetry});

  final _ProviderWorkspaceLoadState loadState;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    if (loadState == _ProviderWorkspaceLoadState.error) {
      return LifeNestStatePanel.error(
        title: 'Unable to load provider workspace',
        body:
            'Provider workspace needs the healthcare marketplace API. Try again when the connection is ready.',
        onAction: onRetry,
      );
    }

    return const LifeNestStatePanel(
      icon: Icons.sync_outlined,
      title: 'Loading provider workspace',
      body:
          'Checking profile, taxonomy, credentials, and availability readiness.',
    );
  }
}

class _ProviderOnboardingPanel extends StatelessWidget {
  const _ProviderOnboardingPanel({required this.snapshot});

  final HealthcareProviderMarketplaceSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    final profile = snapshot.profile.marketplaceProfile;

    return _Panel(
      icon: Icons.health_and_safety_outlined,
      title: 'Onboarding and profile editing',
      subtitle:
          'Category, patient groups, tools, languages, pricing, work preferences, and care philosophy.',
      children: [
        _ChipRow(labels: _onboardingLabels(snapshot)),
        _ProfileField(
          label: 'Years of experience',
          value: profile.yearsOfExperience.toString(),
        ),
        _ProfileField(
          label: 'Care philosophy',
          value: profile.carePhilosophy ?? 'Provider profile copy not listed.',
        ),
        _ProfileField(label: 'Pricing', value: _pricingSummary(profile)),
      ],
    );
  }

  List<String> _onboardingLabels(
    HealthcareProviderMarketplaceSnapshot snapshot,
  ) {
    final profile = snapshot.profile.marketplaceProfile;
    final labels = <String>[
      ...profile.providerCategories.take(2).map(_humanize),
      ...profile.patientGroups.take(2).map(_humanize),
      ...profile.equipment
          .take(2)
          .map((item) => '${_humanize(item.tool)}: ${item.familiarity}'),
      if (profile.remoteConsultations) 'Remote consultations',
      if (profile.homeVisits) 'Home visits',
      if (profile.emergencyAvailability) 'Emergency callouts',
    ];

    return _uniqueLabels(labels);
  }
}

class _CredentialPanel extends StatelessWidget {
  const _CredentialPanel({required this.profile});

  final HealthcareProviderProfile profile;

  @override
  Widget build(BuildContext context) {
    final marketplaceProfile = profile.marketplaceProfile;
    final credentials = marketplaceProfile.credentialSummaries;

    return _Panel(
      icon: Icons.badge_outlined,
      title: 'Qualification management',
      subtitle:
          'Credential uploads stay private; public profiles show only safe trust badges.',
      children: [
        if (credentials.isEmpty)
          const _StateRow(
            label: 'Credential uploads',
            status: 'Private intent required',
            icon: Icons.lock_outline,
          )
        else
          for (final credential in credentials.take(3))
            _StateRow(
              label: credential.title,
              status: _credentialStatusLabel(credential.verificationStatus),
              icon: credential.verificationStatus == 'approved'
                  ? Icons.verified_outlined
                  : Icons.pending_actions_outlined,
            ),
        const _StateRow(
          label: 'Expiry tracking',
          status: '60 day reminder',
          icon: Icons.event_repeat_outlined,
        ),
      ],
    );
  }
}

class _AvailabilityPanel extends StatelessWidget {
  const _AvailabilityPanel({required this.snapshot});

  final HealthcareProviderMarketplaceSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    final profile = snapshot.profile.marketplaceProfile;

    return _Panel(
      icon: Icons.schedule_outlined,
      title: 'Availability setup',
      subtitle:
          'Recurring rules, same-day openings, emergency callouts, home visits, and remote modes.',
      children: [
        _StateRow(
          label: _availabilityLabel(snapshot.availabilityWindows),
          status: _availabilityStatus(snapshot.availabilityWindows),
          icon: Icons.calendar_view_week_outlined,
        ),
        _StateRow(
          label: 'Same-day openings',
          status: _sameDayStatus(snapshot),
          icon: Icons.today_outlined,
        ),
        _StateRow(
          label: 'Home visit radius',
          status: profile.serviceRadiusKm == null
              ? 'Not listed'
              : '${profile.serviceRadiusKm!.toStringAsFixed(0)} km',
          icon: Icons.radar_outlined,
        ),
      ],
    );
  }
}

class _ProviderDashboardPanel extends StatelessWidget {
  const _ProviderDashboardPanel({required this.snapshot});

  final HealthcareProviderMarketplaceSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    final profile = snapshot.profile;
    final marketplaceProfile = profile.marketplaceProfile;
    final safetyReview = marketplaceProfile.safetyReview;
    final approvedForDiscovery = profile.approvedForDiscovery;
    final moderationSafe = safetyReview.moderationSafe;

    return _Panel(
      icon: Icons.shield_outlined,
      title: 'Trust and discovery dashboard',
      subtitle:
          'Approved-only search, moderation-safe profile copy, trust badges, and slot hold readiness.',
      children: [
        _ChipRow(
          labels: [
            approvedForDiscovery
                ? 'Approved search ready'
                : 'Approved search: locked until credentials pass',
            moderationSafe ? 'Moderation-safe' : 'Moderation review required',
            'Non-diagnostic',
          ],
        ),
        _StateRow(
          label: 'Search indexing',
          status: approvedForDiscovery ? 'Ready' : 'Pending verification',
          icon: Icons.manage_search_outlined,
        ),
        _StateRow(
          label: 'Slot holds',
          status: snapshot.availabilitySlots.isEmpty
              ? 'Needs available slots'
              : '10 minute hold policy',
          icon: Icons.lock_clock_outlined,
        ),
        _StateRow(
          label: 'Trust badges',
          status: marketplaceProfile.trustBadges.isEmpty
              ? 'Public badges pending'
              : '${marketplaceProfile.trustBadges.length} public',
          icon: Icons.workspace_premium_outlined,
        ),
        if (safetyReview.reviewRequired) ...[
          _StateRow(
            label: 'Safety review',
            status: safetyReview.publicGuidance,
            icon: Icons.health_and_safety_outlined,
          ),
          _StateRow(
            label: 'Review gate',
            status: safetyReview.signalCodes.isEmpty
                ? safetyReview.reviewGate
                : '${safetyReview.reviewGate}: ${safetyReview.signalCodes.join(', ')}',
            icon: Icons.rule_outlined,
          ),
        ],
      ],
    );
  }
}

class _Panel extends StatelessWidget {
  const _Panel({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.children,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: const Color(0xFF0F766E)),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: theme.textTheme.titleLarge?.copyWith(
                        color: const Color(0xFF10201D),
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      subtitle,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: const Color(0xFF5F6F69),
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          ...children,
        ],
      ),
    );
  }
}

class _ChipRow extends StatelessWidget {
  const _ChipRow({required this.labels});

  final List<String> labels;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final label in labels)
          LifeNestStatusBadge(
            label: label,
            icon: Icons.check_circle_outline,
            color: const Color(0xFF0F766E),
          ),
      ],
    );
  }
}

class _ProfileField extends StatelessWidget {
  const _ProfileField({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: theme.textTheme.labelMedium?.copyWith(
              color: const Color(0xFF5F6F69),
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            value,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF10201D),
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _StateRow extends StatelessWidget {
  const _StateRow({
    required this.label,
    required this.status,
    required this.icon,
  });

  final String label;
  final String status;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Row(
        children: [
          Icon(icon, color: const Color(0xFF0F766E), size: 22),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF10201D),
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
          const SizedBox(width: 10),
          LifeNestStatusBadge(
            label: status,
            icon: Icons.circle_outlined,
            color: const Color(0xFF1A5F7A),
          ),
        ],
      ),
    );
  }
}

class _ProviderWorkspaceTab {
  const _ProviderWorkspaceTab({required this.label, required this.icon});

  final String label;
  final IconData icon;
}

enum _ProviderWorkspaceLoadState { fallback, loading, success, error }

String _humanize(String value) {
  final words = value
      .replaceAll('-', '_')
      .split('_')
      .where((word) => word.trim().isNotEmpty)
      .toList(growable: false);
  if (words.isEmpty) {
    return value;
  }

  final normalized = words.map((word) => word.toLowerCase()).join(' ');
  return normalized.length == 1
      ? normalized.toUpperCase()
      : '${normalized[0].toUpperCase()}${normalized.substring(1)}';
}

List<String> _uniqueLabels(List<String> labels) {
  final seen = <String>{};
  final result = <String>[];
  for (final label in labels) {
    if (seen.add(label)) {
      result.add(label);
    }
  }

  return result;
}

String _pricingSummary(HealthcareProviderMarketplaceProfile profile) {
  if (profile.pricing.isEmpty) {
    return 'Pricing not listed';
  }

  final price = profile.pricing.first;
  if (price.label != null && price.label!.trim().isNotEmpty) {
    return price.label!;
  }

  return '${price.currency} ${price.amount.toStringAsFixed(0)} ${price.unit}';
}

String _credentialStatusLabel(String status) {
  return switch (status) {
    'approved' => 'Approved badge',
    'in_review' => 'In review',
    'submitted' => 'Submitted',
    'pending' => 'Pending review',
    'rejected' => 'Needs resubmission',
    'expired' => 'Expired',
    _ => _humanize(status),
  };
}

String _availabilityLabel(
  List<HealthcareProviderAvailabilityWindow> availabilityWindows,
) {
  if (availabilityWindows.isEmpty) {
    return 'Availability schedule';
  }

  final dayIndexes =
      availabilityWindows
          .map((window) => window.dayOfWeek)
          .where((day) => day >= 0 && day <= 6)
          .toSet()
          .toList()
        ..sort();
  const days = [
    'Sundays',
    'Mondays',
    'Tuesdays',
    'Wednesdays',
    'Thursdays',
    'Fridays',
    'Saturdays',
  ];

  final labels = dayIndexes.map((day) => days[day]).toList(growable: false);
  if (labels.length == 1) {
    return labels.first;
  }
  if (labels.length == 2) {
    return '${labels.first} and ${labels.last}';
  }

  return labels.join(', ');
}

String _availabilityStatus(
  List<HealthcareProviderAvailabilityWindow> availabilityWindows,
) {
  if (availabilityWindows.isEmpty) {
    return 'Needs setup';
  }

  final first = availabilityWindows.first;
  return '${first.startsAt}-${first.endsAt}';
}

String _sameDayStatus(HealthcareProviderMarketplaceSnapshot snapshot) {
  final hasSameDayWindow = snapshot.availabilityWindows.any(
    (window) => window.sameDay,
  );
  final hasSameDaySlot = snapshot.availabilitySlots.any((slot) => slot.sameDay);

  return hasSameDayWindow || hasSameDaySlot
      ? 'Provider confirmation required'
      : 'Scheduled only';
}
