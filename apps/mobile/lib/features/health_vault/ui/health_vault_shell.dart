import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../health_ai/health_ai.dart';
import '../data/health_vault_repository.dart';

enum HealthVaultView { saved, ai, reports, milestones }

class HealthVaultShell extends StatefulWidget {
  final HealthVaultSnapshot? initialSnapshot;
  final HealthVaultRepository? repository;
  final ValueChanged<String>? onInterpretReport;

  const HealthVaultShell({
    super.key,
    this.initialSnapshot,
    this.repository,
    this.onInterpretReport,
  });

  @override
  State<HealthVaultShell> createState() => _HealthVaultShellState();
}

class _HealthVaultShellState extends State<HealthVaultShell> {
  late HealthVaultView _view;
  late HealthVaultSnapshot _snapshot;
  Future<HealthVaultSnapshot>? _snapshotFuture;

  @override
  void initState() {
    super.initState();
    _view = HealthVaultView.saved;
    _snapshot = _startingSnapshot();
    _snapshotFuture = _loadSnapshot();
  }

  @override
  void didUpdateWidget(HealthVaultShell oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.repository != widget.repository ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshot = _startingSnapshot();
      _snapshotFuture = _loadSnapshot();
    }
  }

  Future<HealthVaultSnapshot>? _loadSnapshot() {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }

    return repository.fetchSnapshotWithFallback(
      fallback: widget.initialSnapshot ?? HealthVaultSnapshot.empty(),
    );
  }

  HealthVaultSnapshot _startingSnapshot() {
    return widget.initialSnapshot ??
        (widget.repository == null
            ? HealthVaultSnapshot.empty()
            : HealthVaultSnapshot.empty());
  }

  bool _hideUnavailableSeed(HealthVaultSnapshot snapshot) {
    return widget.repository != null &&
        widget.initialSnapshot == null &&
        snapshot.isOfflineFallback;
  }

  Future<void> _deleteEntry(HealthVaultView view, String id) async {
    final repository = widget.repository;
    if (repository == null) return;
    try {
      switch (view) {
        case HealthVaultView.saved:
          await repository.removeSavedReel(id);
        case HealthVaultView.ai:
          await repository.removeSavedAiExplanation(id);
        case HealthVaultView.reports:
          await repository.removeReportMetadata(id);
        case HealthVaultView.milestones:
          await repository.removeMilestone(id);
      }
      final refreshed = await repository.fetchSnapshot();
      if (!mounted) return;
      setState(() {
        _snapshot = refreshed;
        _snapshotFuture = Future<HealthVaultSnapshot>.value(refreshed);
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Health Vault entry deleted.')),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not delete this entry. Please try again.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final snapshotFuture = _snapshotFuture;
    if (snapshotFuture == null) {
      return _buildScaffold(context, snapshot: _snapshot);
    }

    return FutureBuilder<HealthVaultSnapshot>(
      future: snapshotFuture,
      builder: (context, snapshot) {
        final loaded = snapshot.data ?? _snapshot;
        if (snapshot.connectionState == ConnectionState.done &&
            (snapshot.hasError || _hideUnavailableSeed(loaded))) {
          return _unavailableVault(context);
        }
        return _buildScaffold(
          context,
          snapshot: loaded,
          loading: snapshot.connectionState != ConnectionState.done,
          offline: loaded.usesOfflineResilience,
          repositoryBacked: true,
        );
      },
    );
  }

  Widget _unavailableVault(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F4F0),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 20, 18, 32),
          children: const [
            _HealthVaultHeader(),
            SizedBox(height: 16),
            LifeNestStatusMessage(
              title: 'Health Vault unavailable',
              body: 'The vault could not be loaded.',
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildScaffold(
    BuildContext context, {
    required HealthVaultSnapshot snapshot,
    bool loading = false,
    bool offline = false,
    bool repositoryBacked = false,
  }) {
    return Scaffold(
      backgroundColor: const Color(0xFFFDFCFA),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 900;
            final horizontalPadding = wide ? 32.0 : 18.0;

            return ListView(
              padding: EdgeInsets.fromLTRB(
                horizontalPadding,
                20,
                horizontalPadding,
                32,
              ),
              children: [
                const _HealthVaultHeader(),
                const SizedBox(height: 16),
                if (repositoryBacked) ...[
                  _VaultDataBanner(
                    snapshot: snapshot,
                    loading: loading,
                    offline: offline,
                  ),
                  const SizedBox(height: 16),
                ],
                _SafetyBanner(snapshot: snapshot),
                const SizedBox(height: 16),
                _VaultSafeguards(snapshot: snapshot),
                const SizedBox(height: 16),
                _VaultSummary(snapshot: snapshot),
                const SizedBox(height: 16),
                _VaultViewSelector(
                  selected: _view,
                  onSelected: (view) => setState(() => _view = view),
                ),
                const SizedBox(height: 16),
                _SelectedVaultSection(
                  view: _view,
                  snapshot: snapshot,
                  onInterpretReport: widget.onInterpretReport,
                  onDelete: widget.repository == null
                      ? null
                      : (id) => _deleteEntry(_view, id),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _VaultDataBanner extends StatelessWidget {
  final HealthVaultSnapshot snapshot;
  final bool loading;
  final bool offline;

  const _VaultDataBanner({
    required this.snapshot,
    required this.loading,
    required this.offline,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tone = offline ? const Color(0xFF18181B) : const Color(0xFF18181B);
    final title = snapshot.isCached
        ? 'Cached Health Vault snapshot'
        : snapshot.isOfflineFallback
        ? 'Offline fallback active'
        : loading
        ? 'Loading private vault'
        : 'Vault data hydrated';
    final body = snapshot.isCached
        ? 'Showing the last hydrated private Health Vault snapshot while the repository is unavailable.'
        : snapshot.isOfflineFallback
        ? 'Showing the last available Health Vault snapshot while the repository is unavailable.'
        : loading
        ? 'Loading saved reels, AI summaries, report metadata, and milestones from the Health Vault API.'
        : 'Loaded ${snapshot.counts.savedReels} saved reels, ${snapshot.counts.savedAiExplanations} AI saves, ${snapshot.counts.reportMetadataEntries} report records, and ${snapshot.counts.milestones} milestones.';

    return Semantics(
      container: true,
      liveRegion: true,
      label: title,
      child: LifeNestSurfaceCard(
        backgroundColor: offline
            ? const Color(0xFFFDFCFA)
            : const Color(0xFFFDFCFA),
        borderColor: offline
            ? const Color(0xFFFDE68A)
            : const Color(0xFFE7E5E4),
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
                      color: const Color(0xFF18181B),
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    body,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: const Color(0xFF52525B),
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

class _HealthVaultHeader extends StatelessWidget {
  const _HealthVaultHeader();

  @override
  Widget build(BuildContext context) {
    return const Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: LifeNestPageHeader(
            title: 'Health Vault',
            line: 'Private saved health context',
          ),
        ),
        SizedBox(width: 12),
        LifeNestStatusBadge(
          label: 'Private',
          icon: Icons.lock_outline_rounded,
          color: Color(0xFF18181B),
        ),
      ],
    );
  }
}

class _SafetyBanner extends StatelessWidget {
  final HealthVaultSnapshot snapshot;

  const _SafetyBanner({required this.snapshot});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFDFCFA),
      borderColor: const Color(0xFFE7E5E4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.health_and_safety_outlined,
            color: Color(0xFF18181B),
            size: 26,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Education and records only',
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: const Color(0xFF18181B),
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  snapshot.safety.professionalEscalationCopy,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: const Color(0xFF52525B),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _VaultSafeguards extends StatelessWidget {
  final HealthVaultSnapshot snapshot;

  const _VaultSafeguards({required this.snapshot});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final policy = snapshot.policy;
    final safeguards = [
      _SafeguardData(
        label: policy.privateByDefault
            ? 'Private by default'
            : 'Visibility: ${policy.visibilityLabel}',
        body:
            'Health-sensitive saves use ${policy.visibilityLabel} visibility.',
        icon: Icons.lock_outline_rounded,
        color: const Color(0xFF18181B),
      ),
      _SafeguardData(
        label: policy.sharingRequiresExplicitConsent
            ? 'Consent required'
            : 'Consent review needed',
        body: policy.sharingRequiresExplicitConsent
            ? 'Sharing remains off until explicit approval.'
            : 'Review sharing controls before exporting records.',
        icon: Icons.verified_user_outlined,
        color: const Color(0xFF2563EB),
      ),
      _SafeguardData(
        label: snapshot.keepsReportBodiesOutOfSnapshots
            ? 'Report bodies excluded'
            : 'Report storage review',
        body: snapshot.keepsReportBodiesOutOfSnapshots
            ? 'Snapshots keep metadata, not full files or extracted values.'
            : 'Some report payload state is marked as stored.',
        icon: Icons.visibility_off_outlined,
        color: const Color(0xFF18181B),
      ),
      _SafeguardData(
        label: snapshot.nonDiagnosticUseOnly
            ? 'Non-diagnostic only'
            : 'Diagnostic use enabled',
        body: snapshot.nonDiagnosticUseOnly
            ? 'AI actions stay educational and never replace clinician care.'
            : 'Review clinical-use controls before using AI actions.',
        icon: Icons.gpp_maybe_outlined,
        color: const Color(0xFF18181B),
      ),
      _SafeguardData(
        label: snapshot.resilienceLabel,
        body: snapshot.resilienceDescription,
        icon: snapshot.isCached
            ? Icons.cached_outlined
            : snapshot.isOfflineFallback
            ? Icons.cloud_off_outlined
            : Icons.cloud_done_outlined,
        color: const Color(0xFF475569),
      ),
    ];

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Vault safeguards',
            style: theme.textTheme.titleMedium?.copyWith(
              color: const Color(0xFF18181B),
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 12),
          Semantics(
            container: true,
            label: safeguards
                .map((safeguard) => '${safeguard.label}. ${safeguard.body}')
                .join(' '),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final safeguard in safeguards)
                  LifeNestStatusBadge(
                    label: safeguard.label,
                    icon: safeguard.icon,
                    color: safeguard.color,
                  ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          Text(
            snapshot.resilienceDescription,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF52525B),
              height: 1.25,
            ),
          ),
        ],
      ),
    );
  }
}

class _VaultSummary extends StatelessWidget {
  final HealthVaultSnapshot snapshot;

  const _VaultSummary({required this.snapshot});

  @override
  Widget build(BuildContext context) {
    final counts = snapshot.counts;
    final metrics = [
      _VaultMetric(
        label: 'saved reels',
        value: counts.savedReels.toString(),
        icon: Icons.bookmark_added_outlined,
        color: const Color(0xFF18181B),
      ),
      _VaultMetric(
        label: 'AI saves',
        value: counts.savedAiExplanations.toString(),
        icon: Icons.psychology_alt_outlined,
        color: const Color(0xFF2563EB),
      ),
      _VaultMetric(
        label: 'report metadata',
        value: counts.reportMetadataEntries.toString(),
        icon: Icons.description_outlined,
        color: const Color(0xFF18181B),
      ),
      _VaultMetric(
        label: 'milestones',
        value: counts.milestones.toString(),
        icon: Icons.flag_outlined,
        color: const Color(0xFF18181B),
      ),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = constraints.maxWidth >= 760 ? 4 : 2;
        return _ResponsiveWrap(
          columns: columns,
          children: [for (final metric in metrics) _MetricTile(metric: metric)],
        );
      },
    );
  }
}

class _VaultViewSelector extends StatelessWidget {
  final HealthVaultView selected;
  final ValueChanged<HealthVaultView> onSelected;

  const _VaultViewSelector({required this.selected, required this.onSelected});

  @override
  Widget build(BuildContext context) {
    final items = [
      _VaultMode(
        view: HealthVaultView.saved,
        label: 'Saved',
        icon: Icons.bookmark_added_outlined,
      ),
      _VaultMode(
        view: HealthVaultView.ai,
        label: 'AI',
        icon: Icons.psychology_alt_outlined,
      ),
      _VaultMode(
        view: HealthVaultView.reports,
        label: 'Reports',
        icon: Icons.description_outlined,
      ),
      _VaultMode(
        view: HealthVaultView.milestones,
        label: 'Milestones',
        icon: Icons.flag_outlined,
      ),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = constraints.maxWidth >= 720 ? 4 : 2;
        return _ResponsiveWrap(
          columns: columns,
          children: [
            for (final item in items)
              _ModeButton(
                mode: item,
                selected: selected == item.view,
                onTap: () => onSelected(item.view),
              ),
          ],
        );
      },
    );
  }
}

class _SelectedVaultSection extends StatelessWidget {
  final HealthVaultView view;
  final HealthVaultSnapshot snapshot;
  final ValueChanged<String>? onInterpretReport;
  final Future<void> Function(String id)? onDelete;

  const _SelectedVaultSection({
    required this.view,
    required this.snapshot,
    this.onInterpretReport,
    this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    return switch (view) {
      HealthVaultView.saved => _SavedReelsSection(
        items: snapshot.savedReels,
        onDelete: onDelete,
      ),
      HealthVaultView.ai => _AiExplanationSection(
        items: snapshot.savedAiExplanations,
        onDelete: onDelete,
      ),
      HealthVaultView.reports => _ReportsSection(
        items: snapshot.reportMetadataEntries,
        onInterpretReport: onInterpretReport,
        onDelete: onDelete,
      ),
      HealthVaultView.milestones => _MilestonesSection(
        items: snapshot.milestones,
        onDelete: onDelete,
      ),
    };
  }
}

class _SavedReelsSection extends StatelessWidget {
  final List<HealthVaultSavedReel> items;
  final Future<void> Function(String id)? onDelete;

  const _SavedReelsSection({required this.items, this.onDelete});

  @override
  Widget build(BuildContext context) {
    return _VaultSection(
      icon: Icons.bookmark_added_outlined,
      title: 'Saved Reels',
      action: const LifeNestButton(
        label: 'Save reel',
        icon: Icons.add_rounded,
        onPressed: null,
        tone: LifeNestButtonTone.quiet,
      ),
      empty: const LifeNestStatePanel.empty(
        title: 'No saved reels',
        body: 'Educational reels saved from NestReel will appear here.',
      ),
      children: [
        for (final item in items)
          _RecordCard(
            icon: Icons.play_circle_outline_rounded,
            color: const Color(0xFF18181B),
            title: item.title,
            subtitle: '${item.creatorName} - ${item.district}',
            badges: [
              _BadgeData('education only', Icons.school_outlined),
              _BadgeData(
                item.privacy.visibilityLabel,
                Icons.lock_outline_rounded,
              ),
              _BadgeData(
                _consentLabel(item.privacy),
                Icons.verified_user_outlined,
              ),
            ],
            body: item.tags.join('  '),
            action: IconButton(
              tooltip: 'Delete saved reel',
              icon: const Icon(Icons.delete_outline_rounded),
              onPressed: onDelete == null ? null : () => onDelete!(item.id),
            ),
          ),
      ],
    );
  }
}

class _AiExplanationSection extends StatelessWidget {
  final List<HealthVaultSavedAiExplanation> items;
  final Future<void> Function(String id)? onDelete;

  const _AiExplanationSection({required this.items, this.onDelete});

  @override
  Widget build(BuildContext context) {
    return _VaultSection(
      icon: Icons.psychology_alt_outlined,
      title: 'Saved AI Explanations',
      action: const LifeNestButton(
        label: 'Save summary',
        icon: Icons.add_rounded,
        onPressed: null,
        tone: LifeNestButtonTone.quiet,
      ),
      empty: const LifeNestStatePanel.empty(
        title: 'No AI saves',
        body: 'Saved educational summaries will appear here.',
      ),
      children: [
        for (final item in items)
          _RecordCard(
            icon: Icons.psychology_alt_outlined,
            color: const Color(0xFF2563EB),
            title: item.promptSummary,
            subtitle: 'Confidence: ${item.confidenceLabel}',
            badges: [
              _BadgeData('not medical advice', Icons.gpp_maybe_outlined),
              _BadgeData(
                _consentLabel(item.privacy),
                Icons.verified_user_outlined,
              ),
              if (item.clinicianReviewRecommended)
                _BadgeData('review suggested', Icons.badge_outlined),
            ],
            body: item.explanationSummary,
            action: IconButton(
              tooltip: 'Delete saved explanation',
              icon: const Icon(Icons.delete_outline_rounded),
              onPressed: onDelete == null ? null : () => onDelete!(item.id),
            ),
          ),
      ],
    );
  }
}

class _ReportsSection extends StatelessWidget {
  final List<HealthVaultReportMetadataEntry> items;
  final ValueChanged<String>? onInterpretReport;
  final Future<void> Function(String id)? onDelete;

  const _ReportsSection({
    required this.items,
    this.onInterpretReport,
    this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    return _VaultSection(
      icon: Icons.description_outlined,
      title: 'Uploaded Report Metadata',
      action: const LifeNestButton(
        label: 'Add metadata',
        icon: Icons.upload_file_outlined,
        onPressed: null,
        tone: LifeNestButtonTone.quiet,
      ),
      empty: const LifeNestStatePanel.empty(
        title: 'No report metadata',
        body: 'Uploaded file metadata will appear without report values.',
      ),
      children: [
        for (final item in items)
          _ReportMetadataCard(
            item: item,
            onInterpretReport: onInterpretReport,
            onDelete: onDelete,
          ),
      ],
    );
  }
}

class _ReportMetadataCard extends StatelessWidget {
  const _ReportMetadataCard({
    required this.item,
    this.onInterpretReport,
    this.onDelete,
  });

  final HealthVaultReportMetadataEntry item;
  final ValueChanged<String>? onInterpretReport;
  final Future<void> Function(String id)? onDelete;

  bool get canInterpret => item.canRequestNonDiagnosticInterpretation;

  @override
  Widget build(BuildContext context) {
    final route = HealthAiReportInterpretationScreen.locationForReportMetadata(
      reportId: item.id,
      displayName: item.displayName,
      reportKind: item.reportKind,
      fileName: item.file.fileName,
      issuerName: item.issuerName,
      documentDate: item.documentDate,
    );

    return Semantics(
      container: true,
      label:
          '${item.displayName}, report metadata, ${canInterpret ? 'AI interpretation available' : 'AI interpretation unavailable because report body values or diagnostic use are present'}',
      child: _RecordCard(
        icon: Icons.description_outlined,
        color: const Color(0xFF18181B),
        title: item.displayName,
        subtitle: '${item.reportKind} - ${item.file.fileName}',
        badges: [
          _BadgeData(item.storageLabel, Icons.fact_check_outlined),
          if (!item.contentStored)
            _BadgeData('report body excluded', Icons.file_present_outlined),
          if (!item.extractedValuesStored)
            _BadgeData('no values stored', Icons.visibility_off_outlined),
          _BadgeData(item.diagnosticLabel, Icons.gpp_maybe_outlined),
          _BadgeData(_consentLabel(item.privacy), Icons.verified_user_outlined),
        ],
        body: item.issuerName ?? 'Issuer not added',
        action: Wrap(
          spacing: 8,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            LifeNestButton(
              label: 'Interpret with AI',
              icon: canInterpret
                  ? Icons.psychology_alt_outlined
                  : Icons.lock_outline_rounded,
              tone: LifeNestButtonTone.quiet,
              onPressed: canInterpret
                  ? () {
                      final handler = onInterpretReport;
                      if (handler != null) {
                        handler(route);
                        return;
                      }
                      Navigator.of(context).pushNamed(route);
                    }
                  : null,
            ),
            IconButton(
              tooltip: 'Delete report metadata',
              icon: const Icon(Icons.delete_outline_rounded),
              onPressed: onDelete == null ? null : () => onDelete!(item.id),
            ),
          ],
        ),
      ),
    );
  }
}

class _MilestonesSection extends StatelessWidget {
  final List<HealthVaultMilestone> items;
  final Future<void> Function(String id)? onDelete;

  const _MilestonesSection({required this.items, this.onDelete});

  @override
  Widget build(BuildContext context) {
    return _VaultSection(
      icon: Icons.flag_outlined,
      title: 'Milestones',
      action: const LifeNestButton(
        label: 'Add milestone',
        icon: Icons.add_rounded,
        onPressed: null,
        tone: LifeNestButtonTone.quiet,
      ),
      empty: const LifeNestStatePanel.empty(
        title: 'No milestones',
        body: 'Care dates and wellness moments will appear here.',
      ),
      children: [
        for (final item in items)
          _RecordCard(
            icon: Icons.flag_outlined,
            color: const Color(0xFF18181B),
            title: item.title,
            subtitle: '${item.category} - ${item.status}',
            badges: [
              _BadgeData(
                item.privacy.visibilityLabel,
                Icons.lock_outline_rounded,
              ),
              _BadgeData(
                _consentLabel(item.privacy),
                Icons.verified_user_outlined,
              ),
              if (item.dueAt != null) _BadgeData('upcoming', Icons.event),
            ],
            body: item.noteSummary ?? 'No note added',
            action: IconButton(
              tooltip: 'Delete milestone',
              icon: const Icon(Icons.delete_outline_rounded),
              onPressed: onDelete == null ? null : () => onDelete!(item.id),
            ),
          ),
      ],
    );
  }
}

class _VaultSection extends StatelessWidget {
  final IconData icon;
  final String title;
  final Widget action;
  final Widget empty;
  final List<Widget> children;

  const _VaultSection({
    required this.icon,
    required this.title,
    required this.action,
    required this.empty,
    required this.children,
  });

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
              Icon(icon, color: const Color(0xFF18181B), size: 24),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  title,
                  style: theme.textTheme.titleLarge?.copyWith(
                    color: const Color(0xFF18181B),
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 180),
                child: action,
              ),
            ],
          ),
          const SizedBox(height: 14),
          if (children.isEmpty)
            empty
          else
            for (final child in children) ...[
              child,
              if (child != children.last) const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }
}

class _RecordCard extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String title;
  final String subtitle;
  final String body;
  final List<_BadgeData> badges;
  final Widget? action;

  const _RecordCard({
    required this.icon,
    required this.color,
    required this.title,
    required this.subtitle,
    required this.body,
    required this.badges,
    this.action,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFFDFCFA),
        border: Border.all(color: const Color(0xFFE7E5E4)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _IconTile(color: color, icon: icon),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: const Color(0xFF18181B),
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF71717A),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            body,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF18181B),
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final badge in badges)
                LifeNestStatusBadge(
                  label: badge.label,
                  icon: badge.icon,
                  color: color,
                ),
            ],
          ),
          if (action != null) ...[
            const SizedBox(height: 12),
            Align(alignment: Alignment.centerLeft, child: action!),
          ],
        ],
      ),
    );
  }
}

class _ModeButton extends StatelessWidget {
  final _VaultMode mode;
  final bool selected;
  final VoidCallback onTap;

  const _ModeButton({
    required this.mode,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final foreground = selected ? Colors.white : const Color(0xFF18181B);
    final background = selected ? const Color(0xFF18181B) : Colors.white;

    return Semantics(
      button: true,
      selected: selected,
      child: OutlinedButton.icon(
        onPressed: onTap,
        icon: Icon(mode.icon, size: 18),
        label: Text(mode.label, maxLines: 1, overflow: TextOverflow.ellipsis),
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(48, 44),
          foregroundColor: foreground,
          backgroundColor: background,
          side: BorderSide(
            color: selected ? const Color(0xFF18181B) : const Color(0xFFE7E5E4),
          ),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
          textStyle: theme.textTheme.labelLarge?.copyWith(
            fontWeight: FontWeight.w900,
          ),
        ),
      ),
    );
  }
}

class _MetricTile extends StatelessWidget {
  final _VaultMetric metric;

  const _MetricTile({required this.metric});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE7E5E4)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Icon(metric.icon, color: metric.color, size: 22),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                metric.value,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: const Color(0xFF18181B),
                  fontFamily: 'monospace',
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                metric.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.labelSmall?.copyWith(
                  color: const Color(0xFF71717A),
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ResponsiveWrap extends StatelessWidget {
  final int columns;
  final List<Widget> children;

  const _ResponsiveWrap({required this.columns, required this.children});

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final safeColumns = columns <= 0 ? 1 : columns;
        const spacing = 12.0;
        final availableWidth =
            constraints.maxWidth - (spacing * (safeColumns - 1));
        final childWidth = safeColumns == 1
            ? constraints.maxWidth
            : availableWidth / safeColumns;
        final width = childWidth.isFinite && childWidth > 0
            ? childWidth
            : constraints.maxWidth;

        return Wrap(
          spacing: spacing,
          runSpacing: spacing,
          children: [
            for (final child in children) SizedBox(width: width, child: child),
          ],
        );
      },
    );
  }
}

class _IconTile extends StatelessWidget {
  final Color color;
  final IconData icon;

  const _IconTile({required this.color, required this.icon});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(icon, color: Colors.white, size: 22),
    );
  }
}

class _VaultMetric {
  final String label;
  final String value;
  final IconData icon;
  final Color color;

  const _VaultMetric({
    required this.label,
    required this.value,
    required this.icon,
    required this.color,
  });
}

class _SafeguardData {
  final String label;
  final String body;
  final IconData icon;
  final Color color;

  const _SafeguardData({
    required this.label,
    required this.body,
    required this.icon,
    required this.color,
  });
}

class _VaultMode {
  final HealthVaultView view;
  final String label;
  final IconData icon;

  const _VaultMode({
    required this.view,
    required this.label,
    required this.icon,
  });
}

class _BadgeData {
  final String label;
  final IconData icon;

  const _BadgeData(this.label, this.icon);
}

String _consentLabel(HealthVaultRecordPrivacy privacy) {
  return privacy.requiresConsentBeforeSharing
      ? 'consent before sharing'
      : 'sharing on by default';
}
