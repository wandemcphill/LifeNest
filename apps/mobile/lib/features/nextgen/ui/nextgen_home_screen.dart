import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/config/lifenest_district_theme.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../data/nextgen_repository.dart';

class NextGenHomeScreen extends StatefulWidget {
  final NextGenRepository? repository;
  final NextGenHomeSnapshot? initialSnapshot;
  final VoidCallback? onRequestGuardianConsent;
  final ValueChanged<NextGenCollection>? onOpenCollection;
  final ValueChanged<NextGenGuide>? onOpenGuide;

  const NextGenHomeScreen({
    super.key,
    this.repository,
    this.initialSnapshot,
    this.onRequestGuardianConsent,
    this.onOpenCollection,
    this.onOpenGuide,
  });

  @override
  State<NextGenHomeScreen> createState() => _NextGenHomeScreenState();
}

class _NextGenHomeScreenState extends State<NextGenHomeScreen> {
  late NextGenHomeSnapshot _snapshot;
  Future<NextGenHomeSnapshot>? _future;

  @override
  void initState() {
    super.initState();
    _snapshot = widget.initialSnapshot ?? NextGenHomeSnapshot.demo();
    _future = _load();
  }

  @override
  void didUpdateWidget(NextGenHomeScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshot = widget.initialSnapshot ?? NextGenHomeSnapshot.demo();
      _future = _load();
    }
  }

  Future<NextGenHomeSnapshot>? _load() {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }
    return repository.fetchHomeWithFallback(fallback: _snapshot);
  }

  void _reload() {
    setState(() {
      _future = _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final nextGen = LifeNestDistrictThemeData.of(
      context,
      token: LifeNestDistrictToken.nextGen,
    );

    final future = _future;
    if (future == null) {
      return _buildScaffold(context, theme: nextGen, snapshot: _snapshot);
    }

    return FutureBuilder<NextGenHomeSnapshot>(
      future: future,
      builder: (context, snap) {
        final loading = snap.connectionState != ConnectionState.done;
        final snapshot = snap.data ?? _snapshot;
        return _buildScaffold(
          context,
          theme: nextGen,
          snapshot: snapshot,
          repositoryBacked: true,
          loading: loading,
          offline: snap.hasError || (snap.data?.usesOfflineResilience ?? false),
        );
      },
    );
  }

  Widget _buildScaffold(
    BuildContext context, {
    required LifeNestDistrictThemeData theme,
    required NextGenHomeSnapshot snapshot,
    bool repositoryBacked = false,
    bool loading = false,
    bool offline = false,
  }) {
    return Scaffold(
      backgroundColor: theme.surface,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 900;
            final pad = wide ? 32.0 : 18.0;
            return ListView(
              padding: EdgeInsets.fromLTRB(pad, 16, pad, 32),
              children: [
                _NextGenHeader(theme: theme),
                const SizedBox(height: 16),
                if (repositoryBacked) ...[
                  _NextGenDataBanner(
                    theme: theme,
                    snapshot: snapshot,
                    loading: loading,
                    offline: offline,
                    onRetry: loading ? null : _reload,
                  ),
                  const SizedBox(height: 16),
                ],
                if (!snapshot.consentGranted) ...[
                  _NextGenGateCard(
                    theme: theme,
                    gate: snapshot.gate,
                    onRequestGuardianConsent: widget.onRequestGuardianConsent,
                  ),
                  const SizedBox(height: 18),
                  _NextGenSectionHeader(
                    theme: theme,
                    title: 'Safe preview',
                    trailing: 'Locked',
                  ),
                  const SizedBox(height: 12),
                  ...snapshot.previews.map(
                    (preview) => Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: _NextGenPreviewCard(
                        theme: theme,
                        preview: preview,
                      ),
                    ),
                  ),
                ] else ...[
                  _NextGenSectionHeader(
                    theme: theme,
                    title: 'Expert-guided collections',
                    trailing: 'Education',
                  ),
                  const SizedBox(height: 12),
                  ...snapshot.collections.map(
                    (collection) => Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: _NextGenCollectionCard(
                        theme: theme,
                        collection: collection,
                        onTap: widget.onOpenCollection == null
                            ? null
                            : () => widget.onOpenCollection!(collection),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  _NextGenSectionHeader(
                    theme: theme,
                    title: 'Trusted education guides',
                  ),
                  const SizedBox(height: 12),
                  ...snapshot.guides.map(
                    (guide) => Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: _NextGenGuideCard(
                        theme: theme,
                        guide: guide,
                        onTap: widget.onOpenGuide == null
                            ? null
                            : () => widget.onOpenGuide!(guide),
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 12),
                _NextGenSafetyCard(theme: theme, safety: snapshot.safety),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _NextGenHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;

  const _NextGenHeader({required this.theme});

  @override
  Widget build(BuildContext context) {
    final stops = theme.gradientStops.isNotEmpty
        ? theme.gradientStops
        : [theme.primary, theme.primaryDark];
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: stops,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LifeNestStatusBadge(
            label: 'Consent-gated',
            icon: Icons.lock_rounded,
            color: Colors.white,
          ),
          const SizedBox(height: 10),
          Semantics(
            header: true,
            child: Text(
              theme.label,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 26,
                fontWeight: FontWeight.w900,
              ),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Youth education with parent or guardian review',
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.94),
              fontSize: 14,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            'NextGen stays locked until the consent step is complete. '
            'Before then, only neutral preview content is shown.',
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.95),
              fontSize: 14,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _NextGenDataBanner extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final NextGenHomeSnapshot snapshot;
  final bool loading;
  final bool offline;
  final VoidCallback? onRetry;

  const _NextGenDataBanner({
    required this.theme,
    required this.snapshot,
    required this.loading,
    required this.offline,
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    final label = loading ? 'Loading' : snapshot.resilienceLabel;
    final description = loading
        ? 'Refreshing NextGen consent state...'
        : snapshot.resilienceDescription;
    final tone = offline && !loading ? theme.primaryDark : theme.primary;

    return LifeNestSurfaceCard(
      backgroundColor: theme.surfaceAlt,
      borderColor: tone.withValues(alpha: 0.30),
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          if (loading)
            SizedBox.square(
              dimension: 18,
              child: CircularProgressIndicator(strokeWidth: 2, color: tone),
            )
          else
            Icon(
              offline ? Icons.cloud_off_rounded : Icons.verified_user_rounded,
              size: 20,
              color: tone,
            ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: TextStyle(
                    color: tone,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  description,
                  style: const TextStyle(fontSize: 12.5, height: 1.3),
                ),
              ],
            ),
          ),
          if (offline && !loading && onRetry != null)
            TextButton(
              onPressed: onRetry,
              style: TextButton.styleFrom(foregroundColor: tone),
              child: const Text('Retry'),
            ),
        ],
      ),
    );
  }
}

class _NextGenGateCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final NextGenGate gate;
  final VoidCallback? onRequestGuardianConsent;

  const _NextGenGateCard({
    required this.theme,
    required this.gate,
    required this.onRequestGuardianConsent,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      borderColor: theme.primary.withValues(alpha: 0.35),
      backgroundColor: Colors.white,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LifeNestStatusBadge(
            label: 'Safeguarding gate',
            icon: Icons.family_restroom_rounded,
            color: theme.primaryDark,
          ),
          const SizedBox(height: 12),
          Text(
            gate.subtitle,
            style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 8),
          Text(
            gate.explanation,
            style: const TextStyle(fontSize: 14, height: 1.4),
          ),
          const SizedBox(height: 14),
          LifeNestButton(
            label: gate.ctaLabel,
            icon: Icons.mark_email_read_rounded,
            onPressed: onRequestGuardianConsent,
          ),
        ],
      ),
    );
  }
}

class _NextGenSectionHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final String title;
  final String? trailing;

  const _NextGenSectionHeader({
    required this.theme,
    required this.title,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
          ),
        ),
        if (trailing != null)
          LifeNestStatusBadge(label: trailing!, color: theme.primary),
      ],
    );
  }
}

class _NextGenPreviewCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final NextGenPreviewItem preview;

  const _NextGenPreviewCard({required this.theme, required this.preview});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: theme.surfaceAlt,
      child: Row(
        children: [
          _NextGenIconTile(theme: theme, icon: _previewIcon(preview.iconName)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  preview.title,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  preview.summary,
                  style: const TextStyle(fontSize: 12.5, height: 1.35),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  IconData _previewIcon(String iconName) {
    return switch (iconName) {
      'family' => Icons.supervisor_account_rounded,
      'shield' => Icons.shield_rounded,
      _ => Icons.school_rounded,
    };
  }
}

class _NextGenCollectionCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final NextGenCollection collection;
  final VoidCallback? onTap;

  const _NextGenCollectionCard({
    required this.theme,
    required this.collection,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      onTap: onTap,
      child: Row(
        children: [
          _NextGenIconTile(theme: theme, icon: Icons.menu_book_rounded),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  collection.title,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  collection.subtitle,
                  style: const TextStyle(fontSize: 12.5, height: 1.3),
                ),
                const SizedBox(height: 5),
                Text(
                  '${collection.itemCount} lessons',
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: theme.primaryDark,
                  ),
                ),
              ],
            ),
          ),
          if (onTap != null)
            Icon(Icons.chevron_right_rounded, color: theme.primaryDark),
        ],
      ),
    );
  }
}

class _NextGenGuideCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final NextGenGuide guide;
  final VoidCallback? onTap;

  const _NextGenGuideCard({
    required this.theme,
    required this.guide,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      onTap: onTap,
      child: Row(
        children: [
          _NextGenIconTile(theme: theme, icon: Icons.verified_user_rounded),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  guide.name,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  guide.role,
                  style: TextStyle(
                    color: theme.primaryDark,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  guide.summary,
                  style: const TextStyle(fontSize: 12.5, height: 1.3),
                ),
              ],
            ),
          ),
          if (onTap != null)
            Icon(Icons.chevron_right_rounded, color: theme.primaryDark),
        ],
      ),
    );
  }
}

class _NextGenSafetyCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final NextGenSafetyNote safety;

  const _NextGenSafetyCard({required this.theme, required this.safety});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: theme.surfaceAlt,
      borderColor: theme.primary.withValues(alpha: 0.25),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.health_and_safety_rounded, color: theme.primaryDark),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              safety.copy,
              style: const TextStyle(fontSize: 12.5, height: 1.4),
            ),
          ),
        ],
      ),
    );
  }
}

class _NextGenIconTile extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final IconData icon;

  const _NextGenIconTile({required this.theme, required this.icon});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(
        color: theme.surfaceAlt,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Icon(icon, color: theme.primaryDark),
    );
  }
}
