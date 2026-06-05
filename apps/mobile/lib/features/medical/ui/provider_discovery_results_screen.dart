import 'package:flutter/material.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../search/data/search_repository.dart';
import '../data/provider_discovery_repository.dart';

class MedicalProviderDiscoveryResultsScreen extends StatefulWidget {
  const MedicalProviderDiscoveryResultsScreen({
    super.key,
    required this.query,
    this.repository,
    this.initialResult,
  });

  final MedicalProviderDiscoveryQuery query;
  final MedicalProviderDiscoveryRepository? repository;
  final MedicalProviderDiscoveryResult? initialResult;

  @override
  State<MedicalProviderDiscoveryResultsScreen> createState() =>
      _MedicalProviderDiscoveryResultsScreenState();
}

class _MedicalProviderDiscoveryResultsScreenState
    extends State<MedicalProviderDiscoveryResultsScreen> {
  Future<MedicalProviderDiscoveryResult>? _resultFuture;

  @override
  void initState() {
    super.initState();
    _resultFuture = _loadResults();
  }

  @override
  void didUpdateWidget(MedicalProviderDiscoveryResultsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.query.toUri().toString() != widget.query.toUri().toString() ||
        oldWidget.initialResult != widget.initialResult) {
      _resultFuture = _loadResults();
    }
  }

  Future<MedicalProviderDiscoveryResult>? _loadResults() {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }

    return repository.searchApprovedProviders(widget.query);
  }

  void _retry() {
    setState(() {
      _resultFuture = _loadResults();
    });
  }

  @override
  Widget build(BuildContext context) {
    final resultFuture = _resultFuture;
    if (resultFuture == null) {
      return _ProviderDiscoveryScaffold(
        query: widget.query,
        result: widget.initialResult,
        loading: false,
      );
    }

    return FutureBuilder<MedicalProviderDiscoveryResult>(
      future: resultFuture,
      builder: (context, snapshot) {
        return _ProviderDiscoveryScaffold(
          query: widget.query,
          result: snapshot.data ?? widget.initialResult,
          loading: snapshot.connectionState != ConnectionState.done,
          error: snapshot.hasError,
          onRetry: _retry,
        );
      },
    );
  }
}

class _ProviderDiscoveryScaffold extends StatelessWidget {
  const _ProviderDiscoveryScaffold({
    required this.query,
    this.result,
    this.loading = false,
    this.error = false,
    this.onRetry,
  });

  final MedicalProviderDiscoveryQuery query;
  final MedicalProviderDiscoveryResult? result;
  final bool loading;
  final bool error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final providers = result?.approvedProviders ?? const <SearchResult>[];

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      appBar: AppBar(title: const Text('Approved providers')),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 820;
            final horizontalPadding = wide ? 32.0 : 18.0;

            return ListView(
              padding: EdgeInsets.fromLTRB(
                horizontalPadding,
                20,
                horizontalPadding,
                36,
              ),
              children: [
                _ProviderDiscoveryHeader(
                  query: query,
                  result: result,
                  loading: loading,
                ),
                const SizedBox(height: 14),
                _SafetyNotice(
                  copy:
                      result?.providerDiscovery.safetyCopy ??
                      medicalProviderDiscoverySafetyCopy,
                ),
                const SizedBox(height: 14),
                if (error)
                  LifeNestStatePanel.error(
                    title: 'Unable to load approved providers',
                    body:
                        'Provider discovery needs the approved medical directory. Try again when the connection is ready.',
                    onAction: onRetry,
                  )
                else if (loading && result == null)
                  const _ProviderDiscoveryLoading()
                else if (providers.isEmpty)
                  const LifeNestStatePanel.empty(
                    icon: Icons.manage_search_outlined,
                    title: 'No approved providers found',
                    body:
                        'Try a wider district or radius. Only approved doctors and hospitals appear here.',
                  )
                else
                  for (final provider in providers) ...[
                    _ProviderCard(provider: provider),
                    const SizedBox(height: 12),
                  ],
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ProviderDiscoveryHeader extends StatelessWidget {
  const _ProviderDiscoveryHeader({
    required this.query,
    required this.result,
    required this.loading,
  });

  final MedicalProviderDiscoveryQuery query;
  final MedicalProviderDiscoveryResult? result;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final providerCount = result?.approvedProviders.length;

    return Semantics(
      container: true,
      liveRegion: loading,
      label: 'Approved provider discovery, professional review only',
      child: LifeNestSurfaceCard(
        backgroundColor: const Color(0xFFEFF6F3),
        borderColor: const Color(0xFFCFE7DD),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: const Color(0xFF0F766E),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Icon(
                    Icons.local_hospital_outlined,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Approved provider discovery',
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: const Color(0xFF10201D),
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        _headerSubtitle(providerCount, loading),
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: const Color(0xFF4B5F58),
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                const LifeNestStatusBadge(
                  label: 'Professional review only',
                  icon: Icons.health_and_safety_outlined,
                  color: Color(0xFF0F766E),
                ),
                if (query.district != null)
                  LifeNestStatusBadge(
                    label: query.district!,
                    icon: Icons.location_on_outlined,
                    color: const Color(0xFF1A5F7A),
                  ),
                if (query.radiusKm != null)
                  LifeNestStatusBadge(
                    label: '${query.radiusKm!.toStringAsFixed(0)} km radius',
                    icon: Icons.radar_outlined,
                    color: const Color(0xFF1A5F7A),
                  ),
                if (query.reportId != null)
                  const LifeNestStatusBadge(
                    label: 'Report context preserved',
                    icon: Icons.description_outlined,
                    color: Color(0xFFB45309),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  static String _headerSubtitle(int? providerCount, bool loading) {
    if (loading && providerCount == null) {
      return 'Loading approved doctors and hospitals from the medical directory.';
    }

    if (providerCount == null) {
      return 'Use this route to find approved doctors and hospitals for professional review.';
    }

    return '$providerCount approved ${providerCount == 1 ? 'provider' : 'providers'} found from the medical directory.';
  }
}

class _SafetyNotice extends StatelessWidget {
  const _SafetyNotice({required this.copy});

  final String copy;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label: 'Provider discovery safety notice. $copy',
      child: LifeNestSurfaceCard(
        backgroundColor: const Color(0xFFFFFBEB),
        borderColor: const Color(0xFFFDE68A),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(Icons.privacy_tip_outlined, color: Color(0xFFB45309)),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                copy,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFF4B5F58),
                  height: 1.35,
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

class _ProviderCard extends StatelessWidget {
  const _ProviderCard({required this.provider});

  final SearchResult provider;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final displayType = MedicalProviderDiscoveryProviderPolicy.displayType(
      provider,
    );
    final priceRange =
        MedicalProviderDiscoveryProviderPolicy.priceRangeLabel(provider);
    final distance = provider.distanceKm == null
        ? null
        : '${provider.distanceKm!.toStringAsFixed(1)} km away';

    return Semantics(
      container: true,
      label: MedicalProviderDiscoveryProviderPolicy.accessibilityLabel(
        provider,
      ),
      child: LifeNestSurfaceCard(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                color: const Color(0xFF0F766E).withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Icon(
                provider.type == 'hospital'
                    ? Icons.local_hospital_outlined
                    : Icons.badge_outlined,
                color: const Color(0xFF0F766E),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    provider.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: const Color(0xFF10201D),
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    [
                      'Approved $displayType',
                      if (provider.district != null) provider.district!,
                      if (distance != null) distance,
                    ].join(' • '),
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: const Color(0xFF4B5F58),
                      height: 1.35,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      const LifeNestVerifiedBadge(label: 'Approved'),
                      const LifeNestStatusBadge(
                        label: 'Moderation-safe',
                        icon: Icons.shield_outlined,
                        color: Color(0xFF1A5F7A),
                      ),
                      if (provider.rating != null)
                        LifeNestStatusBadge(
                          label: provider.rating!.toStringAsFixed(1),
                          icon: Icons.star_outline_rounded,
                          color: const Color(0xFFB45309),
                        ),
                      if (priceRange != null)
                        LifeNestStatusBadge(
                          label: priceRange,
                          icon: Icons.payments_outlined,
                          color: const Color(0xFF0F766E),
                        ),
                      if (MedicalProviderDiscoveryProviderPolicy.facetFlag(
                        provider,
                        'homeVisits',
                      ))
                        const LifeNestStatusBadge(
                          label: 'Home visit',
                          icon: Icons.home_outlined,
                          color: Color(0xFF1A5F7A),
                        ),
                      if (MedicalProviderDiscoveryProviderPolicy.facetFlag(
                        provider,
                        'remoteConsultations',
                      ))
                        const LifeNestStatusBadge(
                          label: 'Remote',
                          icon: Icons.video_call_outlined,
                          color: Color(0xFF1A5F7A),
                        ),
                      if (MedicalProviderDiscoveryProviderPolicy.facetFlag(
                        provider,
                        'emergencyAvailability',
                      ))
                        const LifeNestStatusBadge(
                          label: 'Emergency callouts',
                          icon: Icons.emergency_outlined,
                          color: Color(0xFFB45309),
                        ),
                    ],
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

class _ProviderDiscoveryLoading extends StatelessWidget {
  const _ProviderDiscoveryLoading();

  @override
  Widget build(BuildContext context) {
    return const LifeNestStatePanel(
      icon: Icons.sync_outlined,
      title: 'Loading approved providers',
      body:
          'Checking approved doctors and hospitals from the medical directory.',
    );
  }
}
