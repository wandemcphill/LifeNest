import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/config/lifenest_district_theme.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../data/vively_repository.dart';

/// Vively (women's wellness) district home.
///
/// First real district experience: data-backed (via [VivelyRepository]) with
/// honest loading / cached / offline states, Vively-themed surfaces, and
/// interactive sections. Other districts can follow this as a template.
///
/// Wiring: this screen is self-contained and can be opened by the route
/// dispatcher or, later, a go_router route for `/districts/vively`. When
/// [repository] is null it renders the bundled safe seed (useful for previews
/// and the dispatcher's static entry).
class VivelyHomeScreen extends StatefulWidget {
  final VivelyRepository? repository;
  final VivelyHomeSnapshot? initialSnapshot;
  final bool seedOnFailure;
  final ValueChanged<VivelyCollection>? onOpenCollection;
  final ValueChanged<VivelyCircle>? onJoinCircle;
  final ValueChanged<VivelyGuide>? onOpenGuide;
  final VoidCallback? onLogCheckIn;

  const VivelyHomeScreen({
    super.key,
    this.repository,
    this.initialSnapshot,
    this.seedOnFailure = false,
    this.onOpenCollection,
    this.onJoinCircle,
    this.onOpenGuide,
    this.onLogCheckIn,
  });

  @override
  State<VivelyHomeScreen> createState() => _VivelyHomeScreenState();
}

class _VivelyHomeScreenState extends State<VivelyHomeScreen> {
  late VivelyHomeSnapshot _snapshot;
  Future<VivelyHomeSnapshot>? _future;

  @override
  void initState() {
    super.initState();
    _snapshot = widget.initialSnapshot ?? VivelyHomeSnapshot.demo();
    _future = _load();
  }

  @override
  void didUpdateWidget(VivelyHomeScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshot = widget.initialSnapshot ?? VivelyHomeSnapshot.demo();
      _future = _load();
    }
  }

  Future<VivelyHomeSnapshot>? _load() {
    final repository = widget.repository;
    if (repository == null) {
      return null;
    }
    return repository.fetchHomeWithFallback();
  }

  void _reload() {
    setState(() {
      _future = _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final vively = LifeNestDistrictThemeData.of(
      context,
      token: LifeNestDistrictToken.vively,
    );

    final future = _future;
    if (future == null) {
      return _buildScaffold(context, theme: vively, snapshot: _snapshot);
    }

    return FutureBuilder<VivelyHomeSnapshot>(
      future: future,
      builder: (context, snap) {
        final loading = snap.connectionState != ConnectionState.done;
        if (snap.hasError) {
          if (widget.seedOnFailure) {
            final seeded = VivelyHomeSnapshot.demo().asOfflineFallback(
              reason: 'repository_unavailable',
            );
            return _buildScaffold(
              context,
              theme: vively,
              snapshot: seeded,
              repositoryBacked: true,
              offline: true,
            );
          }
          return _loadFailure(context, theme: vively, onRetry: _reload);
        }
        if (loading && !snap.hasData) {
          return _loadFailure(
            context,
            theme: vively,
            title: 'Loading Vively',
            body: 'Waiting for the district home.',
          );
        }
        final snapshot = snap.data ?? _snapshot;
        return _buildScaffold(
          context,
          theme: vively,
          snapshot: snapshot,
          repositoryBacked: true,
          loading: loading,
          offline:
              snap.hasError || (snap.data?.usesOfflineResilience ?? false),
        );
      },
    );
  }

  Widget _loadFailure(
    BuildContext context, {
    required LifeNestDistrictThemeData theme,
    String title = 'Vively could not be loaded',
    String body = 'The district home did not return. Demo notes stay off this path.',
    VoidCallback? onRetry,
  }) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F6F2),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: const TextStyle(fontSize: 20)),
              const SizedBox(height: 8),
              Text(body),
              if (onRetry != null) TextButton(onPressed: onRetry, child: const Text('Retry')),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildScaffold(
    BuildContext context, {
    required LifeNestDistrictThemeData theme,
    required VivelyHomeSnapshot snapshot,
    bool repositoryBacked = false,
    bool loading = false,
    bool offline = false,
  }) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F6F2),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 900;
            final pad = wide ? 32.0 : 18.0;
            return ListView(
              padding: EdgeInsets.fromLTRB(pad, 16, pad, 32),
              children: [
                _VivelyHeader(theme: theme),
                const SizedBox(height: 16),
                if (repositoryBacked) ...[
                  _VivelyDataBanner(
                    theme: theme,
                    snapshot: snapshot,
                    loading: loading,
                    offline: offline,
                    onRetry: loading ? null : _reload,
                  ),
                  const SizedBox(height: 16),
                ],
                _VivelyFocusCard(
                  theme: theme,
                  focus: snapshot.focus,
                  onLogCheckIn: widget.onLogCheckIn,
                ),
                const SizedBox(height: 24),
                _VivelySectionHeader(
                  theme: theme,
                  title: 'Explore collections',
                  trailing: '${snapshot.collections.length}',
                ),
                const SizedBox(height: 12),
                ...snapshot.collections.map(
                  (collection) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _VivelyCollectionCard(
                      theme: theme,
                      collection: collection,
                      onTap: widget.onOpenCollection == null
                          ? null
                          : () => widget.onOpenCollection!(collection),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _VivelySectionHeader(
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
                    child: _VivelyCircleCard(
                      theme: theme,
                      circle: circle,
                      onJoin: widget.onJoinCircle == null
                          ? null
                          : () => widget.onJoinCircle!(circle),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _VivelySectionHeader(theme: theme, title: 'Trusted guides'),
                const SizedBox(height: 12),
                ...snapshot.guides.map(
                  (guide) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _VivelyGuideCard(
                      theme: theme,
                      guide: guide,
                      onTap: widget.onOpenGuide == null
                          ? null
                          : () => widget.onOpenGuide!(guide),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _VivelySafetyCard(theme: theme, safety: snapshot.safety),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _VivelyHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;

  const _VivelyHeader({required this.theme});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xFF0F2E24),
            Color(0xFF174536),
            Color(0xFF283A3B),
          ],
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: theme.primary.withValues(alpha: 0.24),
              borderRadius: BorderRadius.circular(999),
              border: Border.all(
                color: theme.accent.withValues(alpha: 0.45),
              ),
            ),
            child: Text(
              theme.subtitle,
              style: const TextStyle(
                color: Color(0xFFFCE7F0),
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(height: 12),
          Semantics(
            header: true,
            child: Text(
              theme.label,
              style: const TextStyle(
                fontFamily: 'Georgia',
                color: Colors.white,
                fontSize: 28,
                letterSpacing: -0.4,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            theme.summary,
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.88),
              fontSize: 14.5,
              height: 1.45,
            ),
          ),
        ],
      ),
    );
  }
}

class _VivelyDataBanner extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final VivelyHomeSnapshot snapshot;
  final bool loading;
  final bool offline;
  final VoidCallback? onRetry;

  const _VivelyDataBanner({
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
        ? 'Refreshing Vively content…'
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

class _VivelyFocusCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final VivelyWellnessFocus focus;
  final VoidCallback? onLogCheckIn;

  const _VivelyFocusCard({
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
            icon: Icons.spa_rounded,
            color: theme.primaryDark,
          ),
          const SizedBox(height: 12),
          Text(
            focus.title,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 6),
          Text(focus.summary, style: const TextStyle(fontSize: 14, height: 1.4)),
          const SizedBox(height: 12),
          Row(
            children: [
              Icon(
                Icons.timeline_rounded,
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

class _VivelySectionHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final String title;
  final String? trailing;

  const _VivelySectionHeader({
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

class _VivelyCollectionCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final VivelyCollection collection;
  final VoidCallback? onTap;

  const _VivelyCollectionCard({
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
            child: Icon(Icons.collections_bookmark_rounded, color: theme.primaryDark),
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

class _VivelyCircleCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final VivelyCircle circle;
  final VoidCallback? onJoin;

  const _VivelyCircleCard({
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
              if (circle.attendeeCount > 0)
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

class _VivelyGuideCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final VivelyGuide guide;
  final VoidCallback? onTap;

  const _VivelyGuideCard({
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
                  '${guide.credential} • ${guide.specialty}',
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

class _VivelySafetyCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final VivelySafetyNote safety;

  const _VivelySafetyCard({required this.theme, required this.safety});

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
