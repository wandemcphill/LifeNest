import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/config/lifenest_district_theme.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../data/herbalnest_repository.dart';

/// HerbalNest district home.
///
/// ## NOTES
/// HerbalNest is regulatory-sensitive. This screen is intentionally
/// education-first: it avoids outcome language, avoids commerce flows, keeps
/// the safety disclaimer visible near the top, and clearly labels practitioner
/// verification state.
class HerbalNestHomeScreen extends StatefulWidget {
  final HerbalNestRepository? repository;
  final HerbalNestHomeSnapshot? initialSnapshot;
  final ValueChanged<HerbalNestCollection>? onOpenCollection;
  final ValueChanged<HerbalNestLearningCircle>? onJoinCircle;
  final ValueChanged<HerbalNestPractitioner>? onOpenPractitioner;
  final VoidCallback? onReviewSafety;

  const HerbalNestHomeScreen({
    super.key,
    this.repository,
    this.initialSnapshot,
    this.onOpenCollection,
    this.onJoinCircle,
    this.onOpenPractitioner,
    this.onReviewSafety,
  });

  @override
  State<HerbalNestHomeScreen> createState() => _HerbalNestHomeScreenState();
}

class _HerbalNestHomeScreenState extends State<HerbalNestHomeScreen> {
  late HerbalNestHomeSnapshot _snapshot;
  Future<HerbalNestHomeSnapshot>? _future;

  @override
  void initState() {
    super.initState();
    _snapshot = widget.initialSnapshot ?? HerbalNestHomeSnapshot.demo();
    _future = _load();
  }

  @override
  void didUpdateWidget(HerbalNestHomeScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.initialSnapshot != widget.initialSnapshot) {
      _snapshot = widget.initialSnapshot ?? HerbalNestHomeSnapshot.demo();
      _future = _load();
    }
  }

  Future<HerbalNestHomeSnapshot>? _load() {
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
    final herbalNest = LifeNestDistrictThemeData.of(
      context,
      token: LifeNestDistrictToken.herbalNest,
    );

    final future = _future;
    if (future == null) {
      return _buildScaffold(
        context,
        theme: herbalNest,
        snapshot: _snapshot,
      );
    }

    return FutureBuilder<HerbalNestHomeSnapshot>(
      future: future,
      builder: (context, snap) {
        final loading = snap.connectionState != ConnectionState.done;
        final snapshot = snap.data ?? _snapshot;
        return _buildScaffold(
          context,
          theme: herbalNest,
          snapshot: snapshot,
          repositoryBacked: true,
          loading: loading,
          offline:
              snap.hasError || (snap.data?.usesOfflineResilience ?? false),
        );
      },
    );
  }

  Widget _buildScaffold(
    BuildContext context, {
    required LifeNestDistrictThemeData theme,
    required HerbalNestHomeSnapshot snapshot,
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
                _HerbalNestHeader(theme: theme),
                const SizedBox(height: 16),
                if (repositoryBacked) ...[
                  _HerbalNestDataBanner(
                    theme: theme,
                    snapshot: snapshot,
                    loading: loading,
                    offline: offline,
                    onRetry: loading ? null : _reload,
                  ),
                  const SizedBox(height: 16),
                ],
                _HerbalNestSafetyCard(
                  theme: theme,
                  safety: snapshot.safety,
                  prominent: true,
                ),
                const SizedBox(height: 16),
                _HerbalNestFocusCard(
                  theme: theme,
                  focus: snapshot.focus,
                  onReviewSafety: widget.onReviewSafety,
                ),
                const SizedBox(height: 24),
                _HerbalNestSectionHeader(
                  theme: theme,
                  title: 'Education collections',
                  trailing: '${snapshot.collections.length}',
                ),
                const SizedBox(height: 12),
                ...snapshot.collections.map(
                  (collection) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _HerbalNestCollectionCard(
                      theme: theme,
                      collection: collection,
                      onTap: widget.onOpenCollection == null
                          ? null
                          : () => widget.onOpenCollection!(collection),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _HerbalNestSectionHeader(
                  theme: theme,
                  title: 'Learning circles',
                  trailing: snapshot.liveCircleCount > 0
                      ? '${snapshot.liveCircleCount} live'
                      : null,
                ),
                const SizedBox(height: 12),
                ...snapshot.circles.map(
                  (circle) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _HerbalNestCircleCard(
                      theme: theme,
                      circle: circle,
                      onJoin: widget.onJoinCircle == null
                          ? null
                          : () => widget.onJoinCircle!(circle),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _HerbalNestSectionHeader(
                  theme: theme,
                  title: 'Verified herbalists',
                  trailing: '${snapshot.verifiedPractitionerCount} verified',
                ),
                const SizedBox(height: 12),
                ...snapshot.practitioners.map(
                  (practitioner) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _HerbalNestPractitionerCard(
                      theme: theme,
                      practitioner: practitioner,
                      onTap: widget.onOpenPractitioner == null
                          ? null
                          : () => widget.onOpenPractitioner!(practitioner),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _HerbalNestSafetyCard(theme: theme, safety: snapshot.safety),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _HerbalNestHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;

  const _HerbalNestHeader({required this.theme});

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

class _HerbalNestDataBanner extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final HerbalNestHomeSnapshot snapshot;
  final bool loading;
  final bool offline;
  final VoidCallback? onRetry;

  const _HerbalNestDataBanner({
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
        ? 'Refreshing HerbalNest education...'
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

class _HerbalNestFocusCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final HerbalNestEducationFocus focus;
  final VoidCallback? onReviewSafety;

  const _HerbalNestFocusCard({
    required this.theme,
    required this.focus,
    required this.onReviewSafety,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      borderColor: theme.primary.withValues(alpha: 0.25),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LifeNestStatusBadge(
            label: focus.topicLabel,
            icon: Icons.menu_book_rounded,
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
              Icon(Icons.fact_check_rounded, size: 16, color: theme.primaryDark),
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
            icon: Icons.rule_rounded,
            onPressed: onReviewSafety,
          ),
        ],
      ),
    );
  }
}

class _HerbalNestSectionHeader extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final String title;
  final String? trailing;

  const _HerbalNestSectionHeader({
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
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
          ),
        ),
        if (trailing != null)
          LifeNestStatusBadge(label: trailing!, color: theme.primaryDark),
      ],
    );
  }
}

class _HerbalNestCollectionCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final HerbalNestCollection collection;
  final VoidCallback? onTap;

  const _HerbalNestCollectionCard({
    required this.theme,
    required this.collection,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 20,
                backgroundColor: theme.surfaceAlt,
                child: Icon(Icons.eco_rounded, color: theme.primaryDark),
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
                    const SizedBox(height: 3),
                    Text(
                      collection.subtitle,
                      style: const TextStyle(fontSize: 12.5, height: 1.3),
                    ),
                  ],
                ),
              ),
              if (onTap != null)
                Icon(Icons.chevron_right_rounded, color: theme.primaryDark),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              LifeNestStatusBadge(
                label: '${collection.itemCount} lessons',
                icon: Icons.article_rounded,
                color: theme.primary,
              ),
              ...collection.tags.map(
                (tag) => LifeNestStatusBadge(label: tag, color: theme.primaryDark),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _HerbalNestCircleCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final HerbalNestLearningCircle circle;
  final VoidCallback? onJoin;

  const _HerbalNestCircleCard({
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
                  color: const Color(0xFF0F7A3A),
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
                child: Text(circle.schedule, style: const TextStyle(fontSize: 12)),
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
              if (circle.moderated)
                LifeNestStatusBadge(
                  label: 'Moderated',
                  icon: Icons.shield_rounded,
                  color: theme.primaryDark,
                ),
            ],
          ),
          const SizedBox(height: 12),
          LifeNestButton(
            label: circle.isLive ? 'Join learning circle' : 'Set a reminder',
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

class _HerbalNestPractitionerCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final HerbalNestPractitioner practitioner;
  final VoidCallback? onTap;

  const _HerbalNestPractitionerCard({
    required this.theme,
    required this.practitioner,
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
                        practitioner.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    if (practitioner.verified)
                      const LifeNestVerifiedBadge()
                    else
                      LifeNestStatusBadge(
                        label: 'Unverified - education listing only',
                        icon: Icons.info_rounded,
                        color: theme.primaryDark,
                      ),
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  '${practitioner.credential} - ${practitioner.specialty}',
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

class _HerbalNestSafetyCard extends StatelessWidget {
  final LifeNestDistrictThemeData theme;
  final HerbalNestSafetyNote safety;
  final bool prominent;

  const _HerbalNestSafetyCard({
    required this.theme,
    required this.safety,
    this.prominent = false,
  });

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: prominent ? const Color(0xFFFFFBEB) : theme.surfaceAlt,
      borderColor: theme.primaryDark.withValues(alpha: prominent ? 0.45 : 0.25),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.policy_rounded, color: theme.primaryDark),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (prominent) ...[
                  Text(
                    'Regulatory safety note',
                    style: TextStyle(
                      color: theme.primaryDark,
                      fontSize: 13,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 4),
                ],
                Text(
                  safety.regulatoryCopy,
                  style: const TextStyle(fontSize: 12.5, height: 1.4),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
