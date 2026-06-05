import 'package:flutter/material.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/awareness_repository.dart';

class AwarenessBloodShell extends StatefulWidget {
  final AwarenessRepository? repository;
  final AwarenessSnapshot? initialSnapshot;

  const AwarenessBloodShell({super.key, this.repository, this.initialSnapshot});

  @override
  State<AwarenessBloodShell> createState() => _AwarenessBloodShellState();
}

class _AwarenessBloodShellState extends State<AwarenessBloodShell> {
  bool _pledged = false;
  bool _pledgePending = false;
  String? _pledgeFeedback;
  late AwarenessSnapshot _snapshot;
  Future<AwarenessSnapshot>? _snapshotFuture;

  @override
  void initState() {
    super.initState();
    _snapshot = widget.initialSnapshot ?? AwarenessSnapshot.demo();
    _snapshotFuture = _loadSnapshot();
  }

  @override
  void didUpdateWidget(AwarenessBloodShell oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.repository != widget.repository ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshot = widget.initialSnapshot ?? AwarenessSnapshot.demo();
      _snapshotFuture = _loadSnapshot();
      _pledged = false;
      _pledgePending = false;
      _pledgeFeedback = null;
    }
  }

  Future<AwarenessSnapshot>? _loadSnapshot() {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }

    return repository.fetchSnapshot();
  }

  @override
  Widget build(BuildContext context) {
    final snapshotFuture = _snapshotFuture;
    if (snapshotFuture == null) {
      return _buildScaffold(context, snapshot: _snapshot);
    }

    return FutureBuilder<AwarenessSnapshot>(
      future: snapshotFuture,
      builder: (context, snapshot) {
        return _buildScaffold(
          context,
          snapshot: snapshot.data ?? _snapshot,
          loading: snapshot.connectionState != ConnectionState.done,
          offline: snapshot.hasError,
          repositoryBacked: true,
        );
      },
    );
  }

  Widget _buildScaffold(
    BuildContext context, {
    required AwarenessSnapshot snapshot,
    bool loading = false,
    bool offline = false,
    bool repositoryBacked = false,
  }) {
    final theme = Theme.of(context);
    final campaign = snapshot.primaryCampaign;
    final bloodRequest = snapshot.primaryBloodRequest;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 18, 18, 112),
          children: [
            _Hero(theme: theme),
            const SizedBox(height: 14),
            const _SafetyNotice(),
            if (repositoryBacked) ...[
              const SizedBox(height: 14),
              _AwarenessDataBanner(
                snapshot: snapshot,
                loading: loading,
                offline: offline,
              ),
            ],
            const SizedBox(height: 16),
            _SectionHeader(
              title: 'Live Awareness',
              subtitle:
                  'Campaigns turn health education into measurable action.',
              theme: theme,
            ),
            const SizedBox(height: 10),
            _CampaignCard(campaign: campaign),
            const SizedBox(height: 18),
            _SectionHeader(
              title: 'Community Support',
              subtitle:
                  'NestPulse visibility support makes verified education easier to find.',
              theme: theme,
            ),
            const SizedBox(height: 10),
            _CommunityAmplificationCard(
              campaign: campaign,
              policy: snapshot.policy,
            ),
            const SizedBox(height: 18),
            _SectionHeader(
              title: 'Blood Network',
              subtitle:
                  'Urgent requests stay facility-screened and consent-led.',
              theme: theme,
            ),
            const SizedBox(height: 10),
            _BloodRequestCard(
              request: bloodRequest,
              pledged: _pledged,
              pledgePending: _pledgePending,
              feedback: _pledgeFeedback,
              onPledge: () => _pledgeDonor(bloodRequest),
            ),
            const SizedBox(height: 18),
            _SectionHeader(
              title: 'Social Impact',
              subtitle: 'Readable static outcomes for low-bandwidth snapshots.',
              theme: theme,
            ),
            const SizedBox(height: 10),
            _ImpactSummaryCard(summary: snapshot.impactSummary),
            const SizedBox(height: 10),
            _ImpactGrid(impact: snapshot.impactSummary.impact),
          ],
        ),
      ),
    );
  }

  Future<void> _pledgeDonor(AwarenessBloodRequest request) async {
    if (_pledgePending || _pledged) {
      return;
    }

    final repository = widget.repository;
    if (repository == null) {
      setState(() {
        _pledged = true;
        _pledgeFeedback = null;
      });
      return;
    }

    setState(() {
      _pledgePending = true;
      _pledgeFeedback = null;
    });

    try {
      final result = await repository.createDonorPledge(
        CreateAwarenessDonorPledgeInput(
          bloodType: request.bloodTypes.isEmpty
              ? 'O+'
              : request.bloodTypes.first,
          city: request.city,
          requestId: request.id,
        ),
      );
      if (!mounted) {
        return;
      }

      setState(() {
        _pledged = result.accepted;
        _pledgeFeedback = result.pledge.safetyNote;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }

      setState(() {
        _pledgeFeedback =
            'Pledge unavailable. Check connection and try again when the verified facility link is reachable.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _pledgePending = false;
        });
      }
    }
  }
}

class _Hero extends StatelessWidget {
  const _Hero({required this.theme});

  final ThemeData theme;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFFFBEB),
      borderColor: const Color(0xFFF59E0B).withValues(alpha: 0.34),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const LifeNestStatusBadge(
            label: 'Awareness foundation',
            icon: Icons.campaign_outlined,
            color: Color(0xFFB45309),
          ),
          const SizedBox(height: 12),
          Text(
            'Community health campaigns',
            style: theme.textTheme.headlineSmall?.copyWith(
              color: const Color(0xFF10201D),
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Blood donation, HIV awareness, screenings, appointments, and community support are tracked as social impact signals, not popularity metrics.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF4B5F58),
              height: 1.45,
            ),
          ),
        ],
      ),
    );
  }
}

class _AwarenessDataBanner extends StatelessWidget {
  const _AwarenessDataBanner({
    required this.snapshot,
    required this.loading,
    required this.offline,
  });

  final AwarenessSnapshot snapshot;
  final bool loading;
  final bool offline;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tone = offline ? const Color(0xFFB45309) : const Color(0xFF0F766E);
    final title = offline
        ? 'Offline fallback active'
        : loading
        ? 'Loading awareness data'
        : 'Awareness data hydrated';
    final body = offline
        ? 'Showing static campaign and blood-network data while the Awareness API is unavailable.'
        : loading
        ? 'Loading campaigns, impact summary, and verified blood requests from the Awareness API.'
        : '${snapshot.campaigns.length} campaigns, ${snapshot.bloodSummary.activeRequests} blood requests, and ${snapshot.impactSummary.totalLivesTouched} lives touched loaded.';

    return Semantics(
      container: true,
      liveRegion: true,
      label: title,
      child: LifeNestSurfaceCard(
        backgroundColor: offline
            ? const Color(0xFFFFFBEB)
            : const Color(0xFFEFF6F3),
        borderColor: offline
            ? const Color(0xFFFDE68A)
            : const Color(0xFFCFE7DD),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(
              offline
                  ? Icons.cloud_off_outlined
                  : loading
                  ? Icons.sync_outlined
                  : Icons.cloud_done_outlined,
              color: tone,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: const Color(0xFF10201D),
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    body,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: const Color(0xFF4B5F58),
                      height: 1.35,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SafetyNotice extends StatelessWidget {
  const _SafetyNotice();

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label:
          'Blood donation safety notice. LifeNest records pledge intent only. Verified facilities confirm donor eligibility.',
      child: LifeNestSurfaceCard(
        backgroundColor: const Color(0xFFEFF6F3),
        borderColor: const Color(0xFFCFE7DD),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(
              Icons.health_and_safety_outlined,
              color: Color(0xFF0F766E),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'LifeNest never decides clinical eligibility. Donor pledges require contact consent and final screening by verified blood-bank staff.',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: const Color(0xFF31463F),
                  height: 1.45,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CampaignCard extends StatelessWidget {
  const _CampaignCard({required this.campaign});

  final AwarenessCampaign campaign;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const _IconTile(
                icon: Icons.radar_outlined,
                color: Color(0xFF7C3AED),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      campaign.title,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    Text(
                      '${campaign.topic} - ${campaign.region}',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF5F6F69),
                      ),
                    ),
                  ],
                ),
              ),
              const LifeNestStatusBadge(
                label: 'Live',
                icon: Icons.wifi_tethering,
                color: Color(0xFF7C3AED),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _MetricPill(
                label:
                    '${_formatCompact(campaign.communityAmplifiers)} amplifiers',
              ),
              _MetricPill(
                label:
                    '${_formatCompact(campaign.impact.screening)} screenings',
              ),
              _MetricPill(
                label:
                    '${_formatCompact(campaign.impact.recovery)} recovery saves',
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _CommunityAmplificationCard extends StatelessWidget {
  const _CommunityAmplificationCard({
    required this.campaign,
    required this.policy,
  });

  final AwarenessCampaign campaign;
  final AwarenessPolicy policy;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final currency = _amplificationCurrencyLabel(policy.amplificationCurrency);
    final bandwidthLabel = policy.lowBandwidthReady
        ? 'Low-bandwidth safe'
        : 'Connection preferred';

    return Semantics(
      container: true,
      label:
          'Community support panel. ${_formatCompact(campaign.communityAmplifiers)} community supporters, ${_formatCompact(campaign.nestPulseAmplification)} $currency visibility support, $bandwidthLabel.',
      child: LifeNestSurfaceCard(
        backgroundColor: const Color(0xFFF5F7FF),
        borderColor: const Color(0xFFD8DEF8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const _IconTile(
                  icon: Icons.volunteer_activism_outlined,
                  color: Color(0xFF4F46E5),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Community support',
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: const Color(0xFF10201D),
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        '$currency visibility support is for verified campaign reach, not medical claims.',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: const Color(0xFF4B5F58),
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
                LifeNestStatusBadge(
                  label: bandwidthLabel,
                  icon: policy.lowBandwidthReady
                      ? Icons.offline_bolt_outlined
                      : Icons.wifi_outlined,
                  color: const Color(0xFF4F46E5),
                ),
              ],
            ),
            const SizedBox(height: 14),
            _SupportSignalRow(
              icon: Icons.people_outline,
              color: const Color(0xFF0F766E),
              label: 'Community amplifiers',
              value: _formatCompact(campaign.communityAmplifiers),
              description: 'People helping reviewed guidance travel.',
            ),
            const SizedBox(height: 10),
            _SupportSignalRow(
              icon: Icons.favorite_border,
              color: const Color(0xFF7C3AED),
              label: '$currency support',
              value: _formatCompact(campaign.nestPulseAmplification),
              description:
                  'Visibility support reserved for safety-reviewed campaigns.',
            ),
            const SizedBox(height: 10),
            _SupportSignalRow(
              icon: Icons.event_available_outlined,
              color: const Color(0xFF0369A1),
              label: 'Clinic handoffs',
              value: _formatCompact(campaign.impact.appointment),
              description: 'Appointments encouraged after education.',
            ),
            const SizedBox(height: 12),
            _PolicySupportLine(policy: policy),
          ],
        ),
      ),
    );
  }
}

class _SupportSignalRow extends StatelessWidget {
  const _SupportSignalRow({
    required this.icon,
    required this.color,
    required this.label,
    required this.value,
    required this.description,
  });

  final IconData icon;
  final Color color;
  final String label;
  final String value;
  final String description;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label: '$label: $value. $description',
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: color, size: 22),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: theme.textTheme.labelLarge?.copyWith(
                    color: const Color(0xFF10201D),
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  description,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF5F6F69),
                    height: 1.25,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Text(
            value,
            textAlign: TextAlign.right,
            style: theme.textTheme.titleMedium?.copyWith(
              color: color,
              fontWeight: FontWeight.w900,
            ),
          ),
        ],
      ),
    );
  }
}

class _PolicySupportLine extends StatelessWidget {
  const _PolicySupportLine({required this.policy});

  final AwarenessPolicy policy;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label:
          'Misinformation amplification ${_policyValueLabel(policy.misinformationAmplification)}. Donor privacy ${_policyValueLabel(policy.donorPrivacy)}.',
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFFFFFFFF),
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: const Color(0xFFD8DEF8)),
        ),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(
                Icons.verified_user_outlined,
                color: Color(0xFF4F46E5),
                size: 20,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Misinformation amplification ${_policyValueLabel(policy.misinformationAmplification)}. Donor privacy stays ${_policyValueLabel(policy.donorPrivacy)}.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF31463F),
                    fontWeight: FontWeight.w800,
                    height: 1.35,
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

class _BloodRequestCard extends StatelessWidget {
  const _BloodRequestCard({
    required this.request,
    required this.pledged,
    required this.pledgePending,
    required this.onPledge,
    this.feedback,
  });

  final AwarenessBloodRequest request;
  final bool pledged;
  final bool pledgePending;
  final String? feedback;
  final VoidCallback onPledge;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      borderColor: const Color(0xFFEF4444).withValues(alpha: 0.24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const _IconTile(
                icon: Icons.bloodtype_outlined,
                color: Color(0xFFDC2626),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${request.bloodTypes.join('/')} donors needed',
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    Text(
                      '${request.facilityName} - ${request.contactWindow}',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF5F6F69),
                      ),
                    ),
                  ],
                ),
              ),
              LifeNestStatusBadge(
                label: _urgencyLabel(request.urgency),
                icon: Icons.priority_high_rounded,
                color: const Color(0xFFDC2626),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            '${request.unitsNeeded} units requested. Pledges are shared only after consent and facility review.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF31463F),
            ),
          ),
          const SizedBox(height: 12),
          LifeNestButton(
            label: pledged
                ? 'Pledge received'
                : pledgePending
                ? 'Sending pledge'
                : 'Pledge as available donor',
            icon: pledged
                ? Icons.check_circle_outline
                : pledgePending
                ? Icons.hourglass_empty_rounded
                : Icons.volunteer_activism_outlined,
            onPressed: pledged || pledgePending ? null : onPledge,
            tone: pledged
                ? LifeNestButtonTone.quiet
                : LifeNestButtonTone.danger,
          ),
          if (feedback != null) ...[
            const SizedBox(height: 10),
            Text(
              feedback!,
              style: theme.textTheme.bodySmall?.copyWith(
                color: const Color(0xFF5F6F69),
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _ImpactSummaryCard extends StatelessWidget {
  const _ImpactSummaryCard({required this.summary});

  final AwarenessImpactSummary summary;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label:
          'Social impact summary. ${summary.totalLivesTouched} lives touched across ${summary.campaigns} ${_plural(summary.campaigns, 'campaign')}.',
      child: LifeNestSurfaceCard(
        backgroundColor: const Color(0xFFEFF6F3),
        borderColor: const Color(0xFFCFE7DD),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(
              Icons.public_outlined,
              color: Color(0xFF0F766E),
              size: 28,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Social outcomes',
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: const Color(0xFF10201D),
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${_formatCompact(summary.totalLivesTouched)} lives touched across ${summary.campaigns} ${_plural(summary.campaigns, 'campaign')}. Counts stay as static text for low-bandwidth review.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: const Color(0xFF31463F),
                      height: 1.35,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ImpactGrid extends StatelessWidget {
  const _ImpactGrid({required this.impact});

  final AwarenessImpactCounts impact;

  @override
  Widget build(BuildContext context) {
    final items = [
      _ImpactItem(
        'Screenings',
        _formatCompact(impact.screening),
        Icons.fact_check_outlined,
        const Color(0xFF0F766E),
      ),
      _ImpactItem(
        'Donations',
        _formatCompact(impact.donation),
        Icons.bloodtype_outlined,
        const Color(0xFFDC2626),
      ),
      _ImpactItem(
        'Appointments',
        _formatCompact(impact.appointment),
        Icons.event_available_outlined,
        const Color(0xFF0369A1),
      ),
      _ImpactItem(
        'Education',
        _formatCompact(impact.education),
        Icons.school_outlined,
        const Color(0xFFB45309),
      ),
      _ImpactItem(
        'Recovery saves',
        _formatCompact(impact.recovery),
        Icons.health_and_safety_outlined,
        const Color(0xFF2E7D32),
      ),
      _ImpactItem(
        'Awareness',
        _formatCompact(impact.awareness),
        Icons.campaign_outlined,
        const Color(0xFF7C3AED),
      ),
    ];

    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        crossAxisSpacing: 10,
        mainAxisSpacing: 10,
        childAspectRatio: 1.35,
      ),
      itemCount: items.length,
      itemBuilder: (context, index) {
        final item = items[index];
        return Semantics(
          container: true,
          label: '${item.label} impact: ${item.value}',
          child: LifeNestSurfaceCard(
            padding: const EdgeInsets.all(14),
            backgroundColor: item.color.withValues(alpha: 0.07),
            borderColor: item.color.withValues(alpha: 0.2),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(item.icon, color: item.color),
                const Spacer(),
                Text(
                  item.value,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    color: item.color,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                Text(
                  item.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.labelMedium?.copyWith(
                    color: const Color(0xFF4B5F58),
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader({
    required this.title,
    required this.subtitle,
    required this.theme,
  });

  final String title;
  final String subtitle;
  final ThemeData theme;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: theme.textTheme.titleLarge?.copyWith(
            color: const Color(0xFF10201D),
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 3),
        Text(
          subtitle,
          style: theme.textTheme.bodySmall?.copyWith(
            color: const Color(0xFF5F6F69),
          ),
        ),
      ],
    );
  }
}

class _IconTile extends StatelessWidget {
  const _IconTile({required this.icon, required this.color});

  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(icon, color: color),
    );
  }
}

class _MetricPill extends StatelessWidget {
  const _MetricPill({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0xFFF4F7F5),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: const Color(0xFF31463F),
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
    );
  }
}

class _ImpactItem {
  const _ImpactItem(this.label, this.value, this.icon, this.color);

  final String label;
  final String value;
  final IconData icon;
  final Color color;
}

String _urgencyLabel(String urgency) {
  return switch (urgency) {
    'critical' => 'Critical',
    'urgent' => 'Urgent',
    _ => 'Routine',
  };
}

String _formatCompact(int value) {
  if (value >= 1000000) {
    return '${(value / 1000000).toStringAsFixed(1)}M';
  }
  if (value >= 1000) {
    final compact = (value / 1000).toStringAsFixed(1);
    return '${compact.endsWith('.0') ? compact.substring(0, compact.length - 2) : compact}K';
  }
  return value.toString();
}

String _amplificationCurrencyLabel(String value) {
  if (value.toLowerCase() == 'nestpulse') {
    return 'NestPulse';
  }

  return _policyValueLabel(value);
}

String _policyValueLabel(String value) {
  return value.replaceAll('_', ' ');
}

String _plural(int count, String word) {
  return count == 1 ? word : '${word}s';
}
