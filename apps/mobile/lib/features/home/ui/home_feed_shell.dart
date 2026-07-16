import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/config/lifenest_imagery.dart';
import '../../../core/layout/lifenest_breakpoints.dart';
import '../../../core/widgets/lifenest_network_image.dart';
import '../../../core/widgets/lifenest_primitives.dart';

class HomeFeedShell extends StatelessWidget {
  final LifeNestDistrict activeDistrict;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;

  const HomeFeedShell({
    super.key,
    required this.activeDistrict,
    this.onDistrictSelected,
  });

  static final List<_FeedItem> _feedItems = [
    _FeedItem(
      title: 'Morning check-in: build a calmer routine',
      meta: '2-min guided video from the Vively wellness team',
      district: DistrictRegistry.vively,
      icon: Icons.play_circle_outline_rounded,
      imageUrl: LifeNestImagery.wellnessVideo,
      kind: 'Video',
      routePath: '/consultations',
      accessibilityStates: ['captions ready'],
      stateBadges: ['Captions'],
    ),
    _FeedItem(
      title: 'Ask a doctor: staying hydrated the right way',
      meta: 'Reviewed by a licensed practitioner on MedSphere',
      district: DistrictRegistry.medSphere,
      icon: Icons.article_outlined,
      imageUrl: LifeNestImagery.practitioner,
      kind: 'Article',
      routePath: '/consultations/book',
      accessibilityStates: ['clinically reviewed'],
      stateBadges: ['Doctor reviewed'],
    ),
    _FeedItem(
      title: 'Reset your form: a 10-minute mobility flow',
      meta: 'Follow-along workout from a FitCircle coach',
      district: DistrictRegistry.fitCircle,
      icon: Icons.fitness_center_rounded,
      imageUrl: LifeNestImagery.fitness,
      kind: 'Course',
      routePath: '/districts/fitcircle',
    ),
    _FeedItem(
      title: 'HerbalNest: what to know before you try a remedy',
      meta: 'Verified herbalist guidance with safety notes',
      district: DistrictRegistry.herbalNest,
      icon: Icons.eco_outlined,
      imageUrl: LifeNestImagery.herbal,
      kind: 'Guide',
      routePath: '/districts/herbalnest',
      accessibilityStates: ['verified herbalist'],
      stateBadges: ['Verified'],
    ),
    _FeedItem(
      title: 'Talking to your teen about screen time',
      meta: 'Submitted by a NextGen community contributor',
      district: DistrictRegistry.nextGen,
      icon: Icons.school_outlined,
      imageUrl: LifeNestImagery.wellnessVideo,
      kind: 'Article',
      routePath: '/districts/nextgen',
      reviewRequired: true,
      accessibilityStates: ['pending clinical review'],
    ),
  ];

  static final List<_CompactItem> _rooms = [
    _CompactItem(
      title: 'LifeNest care circle',
      subtitle: 'Starts in 30 min - 284 RSVPs',
      icon: Icons.live_tv_outlined,
      district: DistrictRegistry.vively,
      status: 'Upcoming',
      routePath: '/rooms',
      accessibilityStates: ['live room preview'],
    ),
    _CompactItem(
      title: 'Trainer warm-up room',
      subtitle: 'Live now - captions available',
      icon: Icons.groups_2_outlined,
      district: DistrictRegistry.fitCircle,
      status: 'Live',
      routePath: '/rooms',
      accessibilityStates: ['live room', 'captions available'],
    ),
    _CompactItem(
      title: 'Clinic Q&A preview',
      subtitle: 'Review-gated professional room',
      icon: Icons.health_and_safety_outlined,
      district: DistrictRegistry.medSphere,
      status: 'Review pending',
      routePath: '/consultations',
      accessibilityStates: ['guest preview', 'review gated'],
    ),
  ];

  static final List<_CompactItem> _groups = [
    _CompactItem(
      title: 'Pregnancy support',
      subtitle: 'Practitioner-led - active today',
      icon: Icons.favorite_border_rounded,
      district: DistrictRegistry.vively,
      status: 'Member',
      routePath: '/support/groups',
    ),
    _CompactItem(
      title: 'Study and sleep',
      subtitle: 'NextGen review-gated preview',
      icon: Icons.nightlight_outlined,
      district: DistrictRegistry.nextGen,
      status: 'Locked',
      locked: true,
      routePath: '/districts/nextgen',
      accessibilityStates: ['locked guest preview'],
    ),
    _CompactItem(
      title: 'Move with care',
      subtitle: '3 posts this week',
      icon: Icons.directions_run_rounded,
      district: DistrictRegistry.fitCircle,
      status: 'Open',
      routePath: '/districts/fitcircle',
    ),
  ];

  static final List<_CompactItem> _courses = [
    _CompactItem(
      title: 'Cycle basics',
      subtitle: '12 lessons - Included in LifeNest',
      icon: Icons.menu_book_outlined,
      district: DistrictRegistry.vively,
      status: 'Continue',
      routePath: '/health-vault',
    ),
    _CompactItem(
      title: 'Movement foundations',
      subtitle: '8 lessons - Free preview',
      icon: Icons.ondemand_video_outlined,
      district: DistrictRegistry.fitCircle,
      status: 'Preview',
      routePath: '/districts/fitcircle',
    ),
    _CompactItem(
      title: 'Creator room hosting',
      subtitle: '5 lessons - Appreciation setup included',
      icon: Icons.workspace_premium_outlined,
      district: DistrictRegistry.thriveMen,
      status: 'Saved',
      routePath: '/creator/studio',
      accessibilityStates: ['commerce appreciation setup'],
    ),
  ];

  static final List<_CreatorItem> _creators = [
    _CreatorItem(
      name: 'Adaeze Wellness',
      subtitle: 'LifeNest creator',
      district: DistrictRegistry.vively,
      verifiedLabel: 'Creator',
      routePath: '/creator/studio',
    ),
    _CreatorItem(
      name: 'Dr. Sola Preview',
      subtitle: 'MedSphere placeholder',
      district: DistrictRegistry.medSphere,
      verifiedLabel: 'Practitioner',
      routePath: '/consultations',
    ),
    _CreatorItem(
      name: 'FitCircle Studio',
      subtitle: 'Workout programs',
      district: DistrictRegistry.fitCircle,
      verifiedLabel: 'Creator',
      routePath: '/creator/studio',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final breakpoint = LifeNestBreakpoints.fromWidth(constraints.maxWidth);
        final horizontalPadding = breakpoint.horizontalPadding;
        final columns = breakpoint.contentColumns;

        return SafeArea(
          top: false,
          child: ListView(
            key: const ValueKey('home-feed-scroll'),
            padding: EdgeInsets.fromLTRB(
              horizontalPadding,
              24,
              horizontalPadding,
              112,
            ),
            children: [
              _HomeHero(activeDistrict: activeDistrict),
              const SizedBox(height: 20),
              _HomeFeedHeader(activeDistrict: activeDistrict),
              const SizedBox(height: 18),
              _DistrictStoryRail(
                activeDistrict: activeDistrict,
                onDistrictSelected: onDistrictSelected,
              ),
              const SizedBox(height: 18),
              _FeaturedBanner(activeDistrict: activeDistrict),
              const SizedBox(height: 24),
              _SectionHeader(
                title: 'For You',
                actionLabel: 'Load more content',
                onAction: () {},
              ),
              const SizedBox(height: 12),
              _ResponsiveGrid(
                columns: columns,
                children: [
                  for (final item in _feedItems) _FeedCard(item: item),
                ],
              ),
              const SizedBox(height: 24),
              _HorizontalPreviewSection(
                title: 'Upcoming Live Rooms',
                items: _rooms,
              ),
              const SizedBox(height: 24),
              _HorizontalPreviewSection(
                title: 'Support Groups',
                items: _groups,
              ),
              const SizedBox(height: 24),
              _TopicRail(activeDistrict: activeDistrict),
              const SizedBox(height: 24),
              _HorizontalPreviewSection(
                title: 'Recommended Courses',
                items: _courses,
              ),
              const SizedBox(height: 24),
              _CreatorRail(creators: _creators),
              const SizedBox(height: 24),
              _StateCoverageGrid(columns: columns),
            ],
          ),
        );
      },
    );
  }
}

class _HomeHero extends StatelessWidget {
  final LifeNestDistrict activeDistrict;

  const _HomeHero({required this.activeDistrict});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final accent = Color(activeDistrict.primaryColorValue);

    return ClipRRect(
      borderRadius: BorderRadius.circular(20),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 260),
        child: Stack(
          children: [
            Positioned.fill(
              child: LifeNestNetworkImage(
                imageUrl: LifeNestImagery.homeHero,
                fallbackColor: accent,
                fallbackIcon: Icons.favorite_rounded,
              ),
            ),
            // Legibility scrim.
            const Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.centerLeft,
                    end: Alignment.centerRight,
                    colors: [Color(0xE6000000), Color(0x66000000), Color(0x1A000000)],
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    decoration: BoxDecoration(
                      color: accent,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: const Text(
                      'Your whole-health community',
                      style: TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w700,
                        fontSize: 12,
                        letterSpacing: 0.2,
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 560),
                    child: Text(
                      'Care, community, and wellness — all in one place.',
                      style: theme.textTheme.headlineMedium?.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.w900,
                        height: 1.1,
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 520),
                    child: Text(
                      'Consult verified doctors, join live health rooms, follow trusted '
                      'creators, and discover safe remedies across six wellness districts.',
                      style: theme.textTheme.bodyLarge?.copyWith(
                        color: Colors.white.withValues(alpha: 0.92),
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: const [
                      _HeroChip(icon: Icons.medical_services_outlined, label: 'Consult a doctor'),
                      _HeroChip(icon: Icons.live_tv_outlined, label: 'Live health rooms'),
                      _HeroChip(icon: Icons.play_circle_outline_rounded, label: 'NestReel'),
                      _HeroChip(icon: Icons.eco_outlined, label: 'Trusted remedies'),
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

class _HeroChip extends StatelessWidget {
  final IconData icon;
  final String label;

  const _HeroChip({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white.withValues(alpha: 0.28)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: Colors.white),
          const SizedBox(width: 6),
          Text(
            label,
            style: const TextStyle(
              color: Colors.white,
              fontWeight: FontWeight.w600,
              fontSize: 13,
            ),
          ),
        ],
      ),
    );
  }
}

class _HomeFeedHeader extends StatelessWidget {
  final LifeNestDistrict activeDistrict;

  const _HomeFeedHeader({required this.activeDistrict});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Made for you in ${activeDistrict.label}',
          style: theme.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          'Fresh videos, live rooms, courses, and trusted creators — picked for your wellness goals.',
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}

class _DistrictStoryRail extends StatelessWidget {
  final LifeNestDistrict activeDistrict;
  final ValueChanged<LifeNestDistrict>? onDistrictSelected;

  const _DistrictStoryRail({
    required this.activeDistrict,
    this.onDistrictSelected,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 46,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemBuilder: (context, index) {
          final district = DistrictRegistry.districts[index];
          final locked = district.id == DistrictRegistry.nextGen.id;
          return LifeNestDistrictChip(
            district: district,
            selected: district.id == activeDistrict.id,
            locked: locked,
            onTap: () => onDistrictSelected?.call(district),
          );
        },
        separatorBuilder: (context, index) => const SizedBox(width: 8),
        itemCount: DistrictRegistry.districts.length,
      ),
    );
  }
}

class _FeaturedBanner extends StatelessWidget {
  final LifeNestDistrict activeDistrict;

  const _FeaturedBanner({required this.activeDistrict});

  @override
  Widget build(BuildContext context) {
    final primary = Color(activeDistrict.primaryColorValue);
    final dark = Color(activeDistrict.primaryDarkColorValue);
    final theme = Theme.of(context);

    return Semantics(
      label: '${activeDistrict.label} featured banner',
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 220),
        child: DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(8),
            gradient: LinearGradient(colors: [dark, primary]),
          ),
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                LifeNestStatusBadge(
                  label: 'Featured',
                  icon: Icons.auto_awesome_outlined,
                  color: Colors.white,
                ),
                const SizedBox(height: 46),
                Text(
                  '${activeDistrict.label} start here',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.headlineSmall?.copyWith(
                    color: Colors.white,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  activeDistrict.summary,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: Colors.white.withValues(alpha: 0.82),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  final String title;
  final String? actionLabel;
  final VoidCallback? onAction;

  const _SectionHeader({required this.title, this.actionLabel, this.onAction});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: theme.textTheme.titleLarge?.copyWith(
              fontWeight: FontWeight.w900,
            ),
          ),
        ),
        if (actionLabel != null)
          TextButton(onPressed: onAction, child: Text(actionLabel!)),
      ],
    );
  }
}

class _ResponsiveGrid extends StatelessWidget {
  final int columns;
  final List<Widget> children;

  const _ResponsiveGrid({required this.columns, required this.children});

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final spacing = 12.0;
        final width =
            (constraints.maxWidth - (spacing * (columns - 1))) /
            columns.clamp(1, 4);

        return Wrap(
          spacing: spacing,
          runSpacing: spacing,
          children: [
            for (final child in children)
              SizedBox(
                width: width.isFinite ? width : constraints.maxWidth,
                child: child,
              ),
          ],
        );
      },
    );
  }
}

class _FeedCard extends StatelessWidget {
  final _FeedItem item;

  const _FeedCard({required this.item});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final districtColor = Color(item.district.primaryColorValue);

    return Semantics(
      container: true,
      label: item.semanticLabel,
      child: LifeNestSurfaceCard(
        onTap: () => _openRoute(context, item.routePath),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: AspectRatio(
                aspectRatio: 16 / 10,
                child: LifeNestNetworkImage(
                  imageUrl: item.imageUrl,
                  fallbackColor: Color(item.district.softColorValue),
                  fallbackIcon: item.icon,
                  fallbackIconColor: districtColor,
                ),
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                LifeNestStatusBadge(label: item.kind, color: districtColor),
                if (item.reviewRequired)
                  const LifeNestStatusBadge(
                    label: 'Review required',
                    icon: Icons.rule_outlined,
                    color: Color(0xFFB45309),
                  ),
                for (final state in item.stateBadges)
                  LifeNestStatusBadge(label: state, color: districtColor),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              item.title,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              item.meta,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HorizontalPreviewSection extends StatelessWidget {
  final String title;
  final List<_CompactItem> items;

  const _HorizontalPreviewSection({required this.title, required this.items});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _SectionHeader(title: title, actionLabel: 'View all', onAction: () {}),
        const SizedBox(height: 12),
        SizedBox(
          height: 152,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemBuilder: (context, index) {
              return _CompactPreviewCard(item: items[index]);
            },
            separatorBuilder: (context, index) => const SizedBox(width: 12),
            itemCount: items.length,
          ),
        ),
      ],
    );
  }
}

class _CompactPreviewCard extends StatelessWidget {
  final _CompactItem item;

  const _CompactPreviewCard({required this.item});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final districtColor = Color(item.district.primaryColorValue);

    return Semantics(
      container: true,
      enabled: !item.locked,
      label: item.semanticLabel,
      child: SizedBox(
        width: 238,
        child: LifeNestSurfaceCard(
          backgroundColor: item.locked ? const Color(0xFFF4F4F5) : null,
          onTap: item.locked ? null : () => _openRoute(context, item.routePath),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    item.locked ? Icons.lock_outline_rounded : item.icon,
                    color: item.locked ? Colors.black45 : districtColor,
                  ),
                  const Spacer(),
                  Flexible(
                    child: Align(
                      alignment: Alignment.centerRight,
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: LifeNestStatusBadge(label: item.status, color: districtColor),
                      ),
                    ),
                  ),
                ],
              ),
              const Spacer(),
              Text(
                item.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                item.subtitle,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TopicRail extends StatelessWidget {
  final LifeNestDistrict activeDistrict;

  const _TopicRail({required this.activeDistrict});

  @override
  Widget build(BuildContext context) {
    final topics = [
      '#${activeDistrict.label}',
      '#rooms',
      '#courses',
      '#captions',
      '#review-ready',
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _SectionHeader(title: 'Highlighted in ${activeDistrict.label}'),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final topic in topics)
              LifeNestStatusBadge(
                label: topic,
                icon: Icons.health_and_safety_outlined,
                color: Color(activeDistrict.primaryColorValue),
              ),
          ],
        ),
      ],
    );
  }
}

class _CreatorRail extends StatelessWidget {
  final List<_CreatorItem> creators;

  const _CreatorRail({required this.creators});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _SectionHeader(
          title: 'Creators to Follow',
          actionLabel: 'See all',
          onAction: () {},
        ),
        const SizedBox(height: 12),
        SizedBox(
          height: 148,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemBuilder: (context, index) {
              return _CreatorMiniCard(creator: creators[index]);
            },
            separatorBuilder: (context, index) => const SizedBox(width: 12),
            itemCount: creators.length,
          ),
        ),
      ],
    );
  }
}

class _CreatorMiniCard extends StatelessWidget {
  final _CreatorItem creator;

  const _CreatorMiniCard({required this.creator});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final districtColor = Color(creator.district.primaryColorValue);

    return SizedBox(
      width: 220,
      child: LifeNestSurfaceCard(
        onTap: () => _openRoute(context, creator.routePath),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
              Row(
                children: [
                  CircleAvatar(
                    backgroundColor: districtColor,
                    foregroundColor: Colors.white,
                    child: Text(creator.name.characters.first),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Align(
                      alignment: Alignment.centerRight,
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: LifeNestVerifiedBadge(
                          label: creator.verifiedLabel,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            const Spacer(),
            Text(
              creator.name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              creator.subtitle,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StateCoverageGrid extends StatelessWidget {
  final int columns;

  const _StateCoverageGrid({required this.columns});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label: 'Home state previews: loading, empty, error, offline, locked',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _SectionHeader(title: 'State Coverage'),
          const SizedBox(height: 12),
          _ResponsiveGrid(
            columns: columns,
            children: const [
              _SkeletonPreviewCard(),
              LifeNestStatePanel.empty(
                title: 'No new rooms',
                body:
                    'Upcoming room slots will appear here as creators publish.',
                actionLabel: 'Browse replays',
              ),
              LifeNestStatePanel.error(
                title: 'Section failed',
                body: 'This section can retry without taking down the feed.',
              ),
              LifeNestStatePanel.offline(),
              LifeNestStatePanel.locked(
                title: 'NextGen placeholder',
                body:
                    'Minor and parent flows stay review-gated until approved.',
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _SkeletonPreviewCard extends StatelessWidget {
  const _SkeletonPreviewCard();

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label: 'Home loading preview',
      child: const LifeNestSurfaceCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            LifeNestSkeletonBox(height: 120),
            SizedBox(height: 12),
            LifeNestSkeletonBox(width: 160, height: 18),
            SizedBox(height: 8),
            LifeNestSkeletonBox(height: 14),
            SizedBox(height: 8),
            LifeNestSkeletonBox(width: 180, height: 14),
          ],
        ),
      ),
    );
  }
}

class _FeedItem {
  final String title;
  final String meta;
  final LifeNestDistrict district;
  final IconData icon;
  final String? imageUrl;
  final String kind;
  final String? routePath;
  final bool reviewRequired;
  final List<String> accessibilityStates;
  final List<String> stateBadges;

  const _FeedItem({
    required this.title,
    required this.meta,
    required this.district,
    required this.icon,
    this.imageUrl,
    required this.kind,
    this.routePath,
    this.reviewRequired = false,
    this.accessibilityStates = const [],
    this.stateBadges = const [],
  });

  String get semanticLabel {
    return [
      title,
      kind.toLowerCase(),
      if (reviewRequired) 'review required',
      for (final state in accessibilityStates) state,
    ].join(', ');
  }
}

class _CompactItem {
  final String title;
  final String subtitle;
  final IconData icon;
  final LifeNestDistrict district;
  final String status;
  final String? routePath;
  final bool locked;
  final List<String> accessibilityStates;

  const _CompactItem({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.district,
    required this.status,
    this.routePath,
    this.locked = false,
    this.accessibilityStates = const [],
  });

  String get semanticLabel {
    final statusLabel = status.toLowerCase();

    return [
      title,
      statusLabel,
      if (locked && statusLabel != 'locked') 'locked',
      for (final state in accessibilityStates) state,
    ].join(', ');
  }
}

class _CreatorItem {
  final String name;
  final String subtitle;
  final LifeNestDistrict district;
  final String verifiedLabel;
  final String? routePath;

  const _CreatorItem({
    required this.name,
    required this.subtitle,
    required this.district,
    required this.verifiedLabel,
    this.routePath,
  });
}

void _openRoute(BuildContext context, String? routePath) {
  if (routePath == null || routePath.isEmpty) {
    return;
  }

  Navigator.of(context).pushNamed(routePath);
}
