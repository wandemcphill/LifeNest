import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/config/lifenest_district_theme.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../data/thrivemen_repository.dart';

/// ThriveMen (men's wellness) district home.
///
/// Data-backed with honest loading, cached, and offline states. When
/// [repository] is null it renders the bundled safe seed for previews and
/// static dispatch.
class ThriveMenHomeScreen extends StatefulWidget {
  final ThriveMenRepository? repository;
  final ThriveMenHomeSnapshot? initialSnapshot;
  final ValueChanged<ThriveMenCollection>? onOpenCollection;
  final ValueChanged<ThriveMenCircle>? onJoinCircle;
  final ValueChanged<ThriveMenGuide>? onOpenGuide;
  final VoidCallback? onLogCheckIn;

  const ThriveMenHomeScreen({
    super.key,
    this.repository,
    this.initialSnapshot,
    this.onOpenCollection,
    this.onJoinCircle,
    this.onOpenGuide,
    this.onLogCheckIn,
  });

  @override
  State<ThriveMenHomeScreen> createState() => _ThriveMenHomeScreenState();
}

class _ThriveMenHomeScreenState extends State<ThriveMenHomeScreen> {
  late ThriveMenHomeSnapshot _snapshot;
  Future<ThriveMenHomeSnapshot>? _future;

  @override
  void initState() {
    super.initState();
    _snapshot = widget.initialSnapshot ?? ThriveMenHomeSnapshot.demo();
    _future = _load();
  }

  @override
  void didUpdateWidget(ThriveMenHomeScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshot = widget.initialSnapshot ?? ThriveMenHomeSnapshot.demo();
      _future = _load();
    }
  }

  Future<ThriveMenHomeSnapshot>? _load() {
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
    final thriveMen = LifeNestDistrictThemeData.of(
      context,
      token: LifeNestDistrictToken.thriveMen,
    );

    final future = _future;
    if (future == null) {
      return _buildScaffold(context, theme: thriveMen, snapshot: _snapshot);
    }

    return FutureBuilder<ThriveMenHomeSnapshot>(
      future: future,
      builder: (context, snap) {
        final loading = snap.connectionState != ConnectionState.done;
        final snapshot = snap.data ?? _snapshot;
        return _buildScaffold(
          context,
          theme: thriveMen,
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
    required ThriveMenHomeSnapshot snapshot,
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
                _ThriveMenHeader(theme: theme),
                const SizedBox(height: 16),
                if (repositoryBacked) ...[
                  _ThriveMenDataBanner(
                    theme: theme,
                    snapshot: snapshot,
                    loading: loading,
                    offline: offline,
                    onRetry: loading ? null : _reload,
                  ),
                  const SizedBox(height: 16),
                ],
                _ThriveMenFocusCard(
                  theme: theme,
                  focus: snapshot.focus,
                  onLogCheckIn: widget.onLogCheckIn,
                ),
                const SizedBox(height: 24),
                _ThriveMenSectionHeader(
                  theme: theme,
                  title: 'Explore collections',
                  trailing: '${snapshot.collections.length}',
                ),
                const SizedBox(height: 12),
                ...snapshot.collections.map(
                  (collection) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _ThriveMenCollectionCard(
                      theme: theme,
                      collection: collection,
                      onTap: widget.onOpenCollection == null
                          ? null
                          : () => widget.onOpenCollection!(collection),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _ThriveMenSectionHeader(
                  theme: theme,
                  title: 'Support circles',
                  trailing: snapshot.liveCircleCount > 0
                      ? '${snapshot.liveCircleCount} live'
                      : null,
                ),
                const SizedBox(height: 12),
                ...snapshot.circles.map(
                  (circle) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _ThriveMenCircleCard(
                      theme: theme,
                      circle: circle,
                      onJoin: widget.onJoinCircle == null
                          ? null
                          : () => widget.onJoinCircle!(circle),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _ThriveMenSectionHeader(theme: theme, title: 'Trusted guides'),
                const SizedBox(height: 12),
                ...snapshot.guides.map(
                  (guide) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _ThriveMenGuideCard(
                      theme: theme,
                      guide: guide,
                      onTap: widget.onOpenGuide == null
                          ? null
                          : () => widget.onOpenGuide!(guide),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _ThriveMenSafetyCard(theme: theme, safety: snapshot.safety),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ThriveMenHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;

  const _ThriveMenHeader({required this.theme});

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

class _ThriveMenDataBanner extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final ThriveMenHomeSnapshot snapshot;
  final bool loading;
  final bool offline;
  final VoidCallback? onRetry;

  const _ThriveMenDataBanner({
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
        ? 'Refreshing ThriveMen content...'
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

class _ThriveMenFocusCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final ThriveMenWellnessFocus focus;
  final VoidCallback? onLogCheckIn;

  const _ThriveMenFocusCard({
    required this.theme,
    required this.focus,
    required this.onLogCheckIn,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      borderColor: theme.primary.withValues(alpha: 0.25),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LifeNestStatusBadge(
            label: focus.phaseLabel,
            icon: Icons.fitness_center_rounded,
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
              Icon(
                Icons.psychology_rounded,
                size: 16,
                color: theme.primaryDark,
              ),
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
            label: focus.nextStep,
            icon: Icons.add_task_rounded,
            onPressed: onLogCheckIn,
          ),
        ],
      ),
    );
  }
}

class _ThriveMenSectionHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final String title;
  final String? trailing;

  const _ThriveMenSectionHeader({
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

class _ThriveMenCollectionCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final ThriveMenCollection collection;
  final VoidCallback? onTap;

  const _ThriveMenCollectionCard({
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
            child: Icon(
              Icons.collections_bookmark_rounded,
              color: theme.primaryDark,
            ),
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

class _ThriveMenCircleCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final ThriveMenCircle circle;
  final VoidCallback? onJoin;

  const _ThriveMenCircleCard({
    required this.theme,
    required this.circle,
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
                  circle.title,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              if (circle.isLive)
                LifeNestStatusBadge(
                  label: 'LIVE',
                  icon: Icons.sensors_rounded,
                  color: const Color(0xFFC02748),
                ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            'Hosted by ${circle.host}',
            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Icon(Icons.schedule_rounded, size: 14, color: theme.primaryDark),
              const SizedBox(width: 5),
              Expanded(
                child: Text(
                  circle.schedule,
                  style: const TextStyle(fontSize: 12),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              LifeNestStatusBadge(
                label: '${circle.attendeeCount} joined',
                icon: Icons.group_rounded,
                color: theme.primary,
              ),
              if (circle.anonymousAllowed)
                LifeNestStatusBadge(
                  label: 'Anonymous ok',
                  icon: Icons.shield_rounded,
                  color: theme.primaryDark,
                ),
            ],
          ),
          const SizedBox(height: 12),
          LifeNestButton(
            label: circle.isLive ? 'Join live circle' : 'Set a reminder',
            icon: circle.isLive
                ? Icons.video_call_rounded
                : Icons.notifications_active_rounded,
            tone: circle.isLive
                ? LifeNestButtonTone.primary
                : LifeNestButtonTone.quiet,
            onPressed: onJoin,
          ),
        ],
      ),
    );
  }
}

class _ThriveMenGuideCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final ThriveMenGuide guide;
  final VoidCallback? onTap;

  const _ThriveMenGuideCard({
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
            child: Icon(Icons.person_rounded, color: theme.primaryDark),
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
          if (onTap != null)
            Icon(Icons.chevron_right_rounded, color: theme.primaryDark),
        ],
      ),
    );
  }
}

class _ThriveMenSafetyCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final ThriveMenSafetyNote safety;

  const _ThriveMenSafetyCard({required this.theme, required this.safety});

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
              style: const TextStyle(fontSize: 12.5, height: 1.4),
            ),
          ),
        ],
      ),
    );
  }
}
