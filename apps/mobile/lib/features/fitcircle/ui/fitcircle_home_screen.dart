import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/config/lifenest_district_theme.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../data/fitcircle_repository.dart';

class FitCircleHomeScreen extends StatefulWidget {
  final FitCircleRepository? repository;
  final FitCircleHomeSnapshot? initialSnapshot;
  final ValueChanged<FitCircleCollection>? onOpenCollection;
  final ValueChanged<FitCircleClass>? onJoinClass;
  final ValueChanged<FitCircleGuide>? onOpenGuide;
  final VoidCallback? onStartSession;

  const FitCircleHomeScreen({
    super.key,
    this.repository,
    this.initialSnapshot,
    this.onOpenCollection,
    this.onJoinClass,
    this.onOpenGuide,
    this.onStartSession,
  });

  @override
  State<FitCircleHomeScreen> createState() => _FitCircleHomeScreenState();
}

class _FitCircleHomeScreenState extends State<FitCircleHomeScreen> {
  late FitCircleHomeSnapshot _snapshot;
  Future<FitCircleHomeSnapshot>? _future;

  @override
  void initState() {
    super.initState();
    _snapshot = widget.initialSnapshot ?? FitCircleHomeSnapshot.demo();
    _future = _load();
  }

  @override
  void didUpdateWidget(FitCircleHomeScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshot = widget.initialSnapshot ?? FitCircleHomeSnapshot.demo();
      _future = _load();
    }
  }

  Future<FitCircleHomeSnapshot>? _load() {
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
    final fitCircle = LifeNestDistrictThemeData.of(
      context,
      token: LifeNestDistrictToken.fitCircle,
    );

    final future = _future;
    if (future == null) {
      return _buildScaffold(context, theme: fitCircle, snapshot: _snapshot);
    }

    return FutureBuilder<FitCircleHomeSnapshot>(
      future: future,
      builder: (context, snap) {
        final loading = snap.connectionState != ConnectionState.done;
        final snapshot = snap.data ?? _snapshot;
        return _buildScaffold(
          context,
          theme: fitCircle,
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
    required FitCircleHomeSnapshot snapshot,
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
                _FitCircleHeader(theme: theme),
                const SizedBox(height: 16),
                if (repositoryBacked) ...[
                  _FitCircleDataBanner(
                    theme: theme,
                    snapshot: snapshot,
                    loading: loading,
                    offline: offline,
                    onRetry: loading ? null : _reload,
                  ),
                  const SizedBox(height: 16),
                ],
                _FitCircleFocusCard(
                  theme: theme,
                  focus: snapshot.focus,
                  onStartSession: widget.onStartSession,
                ),
                const SizedBox(height: 24),
                _FitCircleSectionHeader(
                  theme: theme,
                  title: 'Explore collections',
                  trailing: '${snapshot.collections.length}',
                ),
                const SizedBox(height: 12),
                ...snapshot.collections.map(
                  (collection) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _FitCircleCollectionCard(
                      theme: theme,
                      collection: collection,
                      onTap: widget.onOpenCollection == null
                          ? null
                          : () => widget.onOpenCollection!(collection),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _FitCircleSectionHeader(
                  theme: theme,
                  title: 'Live classes',
                  trailing: snapshot.liveClassCount > 0
                      ? '${snapshot.liveClassCount} live'
                      : null,
                ),
                const SizedBox(height: 12),
                ...snapshot.classes.map(
                  (fitClass) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _FitCircleClassCard(
                      theme: theme,
                      fitClass: fitClass,
                      onJoin: widget.onJoinClass == null
                          ? null
                          : () => widget.onJoinClass!(fitClass),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _FitCircleSectionHeader(
                  theme: theme,
                  title: 'Verified trainers',
                ),
                const SizedBox(height: 12),
                ...snapshot.guides.map(
                  (guide) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _FitCircleGuideCard(
                      theme: theme,
                      guide: guide,
                      onTap: widget.onOpenGuide == null
                          ? null
                          : () => widget.onOpenGuide!(guide),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _FitCircleSafetyCard(theme: theme, safety: snapshot.safety),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _FitCircleHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;

  const _FitCircleHeader({required this.theme});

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
          const SizedBox(height: 2),
          Text(
            theme.subtitle,
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.92),
              fontSize: 14,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            theme.summary,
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

class _FitCircleDataBanner extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final FitCircleHomeSnapshot snapshot;
  final bool loading;
  final bool offline;
  final VoidCallback? onRetry;

  const _FitCircleDataBanner({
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
        ? 'Refreshing FitCircle content...'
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
              offline ? Icons.cloud_off_rounded : Icons.verified_rounded,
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

class _FitCircleFocusCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final FitCircleFocus focus;
  final VoidCallback? onStartSession;

  const _FitCircleFocusCard({
    required this.theme,
    required this.focus,
    required this.onStartSession,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      borderColor: theme.primary.withValues(alpha: 0.25),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LifeNestStatusBadge(
            label: focus.label,
            icon: Icons.local_fire_department_rounded,
            color: theme.primaryDark,
          ),
          const SizedBox(height: 12),
          Text(
            focus.title,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 6),
          Text(
            focus.summary,
            style: const TextStyle(fontSize: 14, height: 1.4),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Icon(Icons.timeline_rounded, size: 16, color: theme.primaryDark),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  focus.progressLabel,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: theme.primaryDark,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          LifeNestButton(
            label: focus.ctaLabel,
            icon: Icons.play_arrow_rounded,
            onPressed: onStartSession,
          ),
        ],
      ),
    );
  }
}

class _FitCircleSectionHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final String title;
  final String? trailing;

  const _FitCircleSectionHeader({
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

class _FitCircleCollectionCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final FitCircleCollection collection;
  final VoidCallback? onTap;

  const _FitCircleCollectionCard({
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
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: theme.surfaceAlt,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(Icons.fitness_center_rounded, color: theme.primaryDark),
          ),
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
                const SizedBox(height: 2),
                Text(
                  collection.subtitle,
                  style: const TextStyle(fontSize: 12.5, height: 1.3),
                ),
                const SizedBox(height: 4),
                Text(
                  '${collection.itemCount} resources',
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

class _FitCircleClassCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final FitCircleClass fitClass;
  final VoidCallback? onJoin;

  const _FitCircleClassCard({
    required this.theme,
    required this.fitClass,
    required this.onJoin,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  fitClass.title,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              if (fitClass.isLive)
                LifeNestStatusBadge(
                  label: 'LIVE',
                  icon: Icons.sensors_rounded,
                  color: const Color(0xFFC02748),
                ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            'Led by ${fitClass.host}',
            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Icon(Icons.schedule_rounded, size: 14, color: theme.primaryDark),
              const SizedBox(width: 5),
              Expanded(
                child: Text(
                  fitClass.schedule,
                  style: const TextStyle(fontSize: 12),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          LifeNestStatusBadge(
            label: '${fitClass.attendeeCount} attendees',
            icon: Icons.group_rounded,
            color: theme.primary,
          ),
          const SizedBox(height: 12),
          LifeNestButton(
            label: fitClass.isLive ? 'Join live class' : 'Set a reminder',
            icon: fitClass.isLive
                ? Icons.video_call_rounded
                : Icons.notifications_active_rounded,
            tone: fitClass.isLive
                ? LifeNestButtonTone.primary
                : LifeNestButtonTone.quiet,
            onPressed: onJoin,
          ),
        ],
      ),
    );
  }
}

class _FitCircleGuideCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final FitCircleGuide guide;
  final VoidCallback? onTap;

  const _FitCircleGuideCard({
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
          CircleAvatar(
            radius: 22,
            backgroundColor: theme.surfaceAlt,
            child: Icon(Icons.sports_rounded, color: theme.primaryDark),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        guide.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    if (guide.verified) ...[
                      const SizedBox(width: 6),
                      const LifeNestVerifiedBadge(),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  '${guide.credential} - ${guide.specialty}',
                  style: const TextStyle(fontSize: 12.5, height: 1.3),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _FitCircleSafetyCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final FitCircleSafetyNote safety;

  const _FitCircleSafetyCard({required this.theme, required this.safety});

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
              safety.escalationCopy,
              style: const TextStyle(fontSize: 12.5, height: 1.35),
            ),
          ),
        ],
      ),
    );
  }
}
