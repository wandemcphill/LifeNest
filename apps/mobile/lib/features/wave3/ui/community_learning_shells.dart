import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../consultations/ui/healthcare_rooms_shell.dart';

enum Wave3ShellSection { districtHomes, rooms, supportGroups, courses, states }

class Wave3CommunityLearningShell extends StatelessWidget {
  final Set<Wave3ShellSection> sections;
  final String selectedDistrictToken;
  final bool showOfflineBanner;

  const Wave3CommunityLearningShell({
    super.key,
    this.sections = const {
      Wave3ShellSection.districtHomes,
      Wave3ShellSection.rooms,
      Wave3ShellSection.supportGroups,
      Wave3ShellSection.courses,
      Wave3ShellSection.states,
    },
    this.selectedDistrictToken = LifeNestDistrictToken.vively,
    this.showOfflineBanner = false,
  });

  const Wave3CommunityLearningShell.districtHomes({
    super.key,
    this.selectedDistrictToken = LifeNestDistrictToken.vively,
    this.showOfflineBanner = false,
  }) : sections = const {Wave3ShellSection.districtHomes};

  const Wave3CommunityLearningShell.rooms({
    super.key,
    this.selectedDistrictToken = LifeNestDistrictToken.vively,
    this.showOfflineBanner = false,
  }) : sections = const {Wave3ShellSection.rooms, Wave3ShellSection.states};

  const Wave3CommunityLearningShell.supportGroups({
    super.key,
    this.selectedDistrictToken = LifeNestDistrictToken.vively,
    this.showOfflineBanner = false,
  }) : sections = const {
         Wave3ShellSection.supportGroups,
         Wave3ShellSection.states,
       };

  const Wave3CommunityLearningShell.courses({
    super.key,
    this.selectedDistrictToken = LifeNestDistrictToken.vively,
    this.showOfflineBanner = false,
  }) : sections = const {Wave3ShellSection.courses, Wave3ShellSection.states};

  static const List<_PreviewTileData> _roomTiles = [
    _PreviewTileData(
      title: 'Rooms discovery',
      eyebrow: 'Browse',
      body:
          'Care-space shelves for consultations, waiting rooms, moderated support, and backend-gated live care rooms.',
      icon: Icons.travel_explore_rounded,
      chips: ['Consultation', 'Support', 'Waiting'],
      statusLabel: 'Discovery',
    ),
    _PreviewTileData(
      title: 'Room detail',
      eyebrow: 'Before joining',
      body:
          'Room overview with provider identity, credential status, care context, and consent-gated entry.',
      icon: Icons.forum_outlined,
      chips: ['Provider', 'Consent', 'Care context'],
      statusLabel: 'Detail',
    ),
    _PreviewTileData(
      title: 'Room player',
      eyebrow: 'Live session',
      body:
          'Clinical session surface for provider identity, patient-visible chat, patient notes, and reconnect states.',
      icon: Icons.play_circle_outline_rounded,
      chips: ['Chat', 'Notes', 'Reconnect'],
      statusLabel: 'Player',
    ),
    _PreviewTileData(
      title: 'Host controls',
      eyebrow: 'Moderation',
      body:
          'Provider and moderator controls for mute, admit, end room, and safety review states.',
      icon: Icons.admin_panel_settings_outlined,
      chips: ['Mute', 'Admit', 'End'],
      statusLabel: 'Host',
    ),
    _PreviewTileData(
      title: 'Room setup',
      eyebrow: 'Create',
      body:
          'Room configuration for type, provider credential visibility, consent requirements, and feature gates.',
      icon: Icons.tune_rounded,
      chips: ['Room type', 'Consent', 'Feature gate'],
      statusLabel: 'Setup',
    ),
    _PreviewTileData(
      title: 'Room replays',
      eyebrow: 'After live',
      body:
          'Post-session summaries with patient-visible notes, follow-up placeholders, and no rating prompt.',
      icon: Icons.replay_circle_filled_outlined,
      chips: ['Summary', 'Follow-up', 'Saved'],
      statusLabel: 'Replay',
    ),
  ];

  static const List<_PreviewTileData> _supportTiles = [
    _PreviewTileData(
      title: 'Support group discovery',
      eyebrow: 'Find a circle',
      body:
          'Topic browse for moderated wellness support rooms with care-safe entry copy and review states.',
      icon: Icons.groups_2_outlined,
      chips: ['Moderated', 'Care norms', 'Review state'],
      statusLabel: 'Discovery',
    ),
    _PreviewTileData(
      title: 'Support group home',
      eyebrow: 'Group space',
      body:
          'Support room shell with pinned guidance, moderator status, and neutral pause or review copy.',
      icon: Icons.home_work_outlined,
      chips: ['Guidance', 'Moderator', 'Room'],
      statusLabel: 'Home',
    ),
    _PreviewTileData(
      title: 'Support post detail',
      eyebrow: 'Conversation',
      body:
          'Discussion detail for replies, saved context, neutral review notices, and reporting without identity exposure.',
      icon: Icons.mark_chat_unread_outlined,
      chips: ['Replies', 'Privacy', 'Report'],
      statusLabel: 'Detail',
    ),
  ];

  static const List<_PreviewTileData> _courseTiles = [
    _PreviewTileData(
      title: 'Course discovery',
      eyebrow: 'Catalog',
      body:
          'District catalog preview with featured course, lesson length, creator badge, and filters.',
      icon: Icons.school_outlined,
      chips: ['Featured', 'Lessons', 'Filters'],
      statusLabel: 'Discovery',
    ),
    _PreviewTileData(
      title: 'Course detail',
      eyebrow: 'Syllabus',
      body:
          'Detail page preview with overview, curriculum, progress, resources, and review state.',
      icon: Icons.menu_book_outlined,
      chips: ['Overview', 'Curriculum', 'Resources'],
      statusLabel: 'Detail',
    ),
    _PreviewTileData(
      title: 'Course player',
      eyebrow: 'Learning',
      body:
          'Lesson player shell with media area, notes, resource drawer, progress rail, and quiz stub.',
      icon: Icons.ondemand_video_outlined,
      chips: ['Lesson', 'Notes', 'Quiz'],
      statusLabel: 'Player',
    ),
    _PreviewTileData(
      title: 'Course completion',
      eyebrow: 'Done',
      body:
          'Completion preview with certificate placeholder, reflection prompt, next course, and share.',
      icon: Icons.workspace_premium_outlined,
      chips: ['Certificate', 'Reflect', 'Next'],
      statusLabel: 'Complete',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final selectedDistrict = DistrictRegistry.byToken(selectedDistrictToken);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 28),
          children: [
            _Wave3Header(selectedDistrict: selectedDistrict),
            if (showOfflineBanner) ...[
              const SizedBox(height: 14),
              const LifeNestOfflineBanner(
                label:
                    'Offline preview - community learning actions are paused.',
              ),
            ],
            if (sections.contains(Wave3ShellSection.districtHomes)) ...[
              const SizedBox(height: 18),
              const _DistrictHomesSection(),
            ],
            if (sections.contains(Wave3ShellSection.rooms)) ...[
              const SizedBox(height: 18),
              _PreviewTilesSection(
                title: 'Rooms',
                eyebrow: 'Care rooms and review gates',
                body:
                    'Static healthcare-safe room surfaces for lobby, waiting, consent, consultation, and recovery states.',
                tiles: _roomTiles,
                accent: const Color(0xFF2563EB),
              ),
            ],
            if (sections.contains(Wave3ShellSection.supportGroups)) ...[
              const SizedBox(height: 18),
              _PreviewTilesSection(
                title: 'Support groups',
                eyebrow: 'Moderated wellness support',
                body:
                    'Static support room surfaces with neutral review, pause, and moderator states.',
                tiles: _supportTiles,
                accent: const Color(0xFF0F766E),
              ),
            ],
            if (sections.contains(Wave3ShellSection.courses)) ...[
              const SizedBox(height: 18),
              _PreviewTilesSection(
                title: 'Courses',
                eyebrow: 'Guided learning',
                body:
                    'Static learning surfaces for course discovery, detail, player, and completion flows.',
                tiles: _courseTiles,
                accent: const Color(0xFF7C3AED),
              ),
            ],
            if (sections.contains(Wave3ShellSection.states)) ...[
              const SizedBox(height: 18),
              const _StatePanelsSection(),
            ],
            if (sections.contains(Wave3ShellSection.rooms)) ...[
              const SizedBox(height: 18),
              const HealthcareRoomsShell(showSupportRoom: false),
            ],
            if (sections.contains(Wave3ShellSection.supportGroups)) ...[
              const SizedBox(height: 18),
              const HealthcareSupportRoomShell(),
            ],
          ],
        ),
      ),
    );
  }
}

class _Wave3Header extends StatelessWidget {
  final LifeNestDistrict selectedDistrict;

  const _Wave3Header({required this.selectedDistrict});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final primary = Color(selectedDistrict.primaryColorValue);

    return LifeNestSurfaceCard(
      backgroundColor: Color(selectedDistrict.softColorValue),
      borderColor: primary.withValues(alpha: 0.24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              LifeNestStatusBadge(
                label: 'Wave 3',
                icon: Icons.auto_awesome_outlined,
                color: primary,
              ),
              LifeNestStatusBadge(
                label: selectedDistrict.label,
                icon: Icons.location_city_outlined,
                color: primary,
              ),
              const LifeNestVerifiedBadge(label: 'Static shell'),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            'Community learning shells',
            style: theme.textTheme.headlineSmall?.copyWith(
              fontWeight: FontWeight.w900,
              color: theme.colorScheme.onSurface,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Reusable preview components for district homes, rooms, support groups, courses, and shared UI states.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _DistrictHomesSection extends StatelessWidget {
  const _DistrictHomesSection();

  @override
  Widget build(BuildContext context) {
    return _Wave3Section(
      title: 'District homes',
      eyebrow: 'Six districts and base template',
      body:
          'Canonical district homes use the same static template while preserving district color, label, and review rules.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _BaseDistrictTemplateCard(),
          const SizedBox(height: 14),
          _ResponsiveGrid(
            minTileWidth: 270,
            spacing: 14,
            children: [
              for (final district in DistrictRegistry.districts)
                _DistrictHomeCard(district: district),
            ],
          ),
        ],
      ),
    );
  }
}

class _BaseDistrictTemplateCard extends StatelessWidget {
  const _BaseDistrictTemplateCard();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.dashboard_customize_outlined, size: 22),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Base district template',
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            'Hero summary, quick actions, live rooms, support groups, course rail, state panels, and review-gated placeholders.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 14),
          const Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              LifeNestStatusBadge(
                label: 'Rooms rail',
                icon: Icons.forum_outlined,
              ),
              LifeNestStatusBadge(
                label: 'Support groups',
                icon: Icons.groups_2_outlined,
              ),
              LifeNestStatusBadge(
                label: 'Courses',
                icon: Icons.school_outlined,
              ),
              LifeNestStatusBadge(
                label: 'State panels',
                icon: Icons.info_outline_rounded,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _DistrictHomeCard extends StatelessWidget {
  final LifeNestDistrict district;

  const _DistrictHomeCard({required this.district});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final primary = Color(district.primaryColorValue);
    final isNextGen = district.token == LifeNestDistrictToken.nextGen;
    final isMedSphere = district.token == LifeNestDistrictToken.medSphere;

    return LifeNestSurfaceCard(
      backgroundColor: Color(district.softColorValue),
      borderColor: primary.withValues(alpha: 0.24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LifeNestDistrictChip(district: district, locked: isNextGen),
          const SizedBox(height: 14),
          Text(
            '${district.label} district home',
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w900,
              color: theme.colorScheme.onSurface,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            district.subtitle,
            style: theme.textTheme.labelLarge?.copyWith(
              color: primary,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            district.summary,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              if (isNextGen)
                const LifeNestStatusBadge(
                  label: 'Review-gated placeholder',
                  icon: Icons.verified_user_outlined,
                  color: Color(0xFF7B5EA7),
                ),
              if (isMedSphere)
                const LifeNestStatusBadge(
                  label: 'Clinical placeholder',
                  icon: Icons.medical_services_outlined,
                  color: Color(0xFF1A5F7A),
                ),
              LifeNestStatusBadge(
                label: 'Rooms',
                icon: Icons.forum_outlined,
                color: primary,
              ),
              LifeNestStatusBadge(
                label: 'Courses',
                icon: Icons.school_outlined,
                color: primary,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _PreviewTilesSection extends StatelessWidget {
  final String title;
  final String eyebrow;
  final String body;
  final List<_PreviewTileData> tiles;
  final Color accent;

  const _PreviewTilesSection({
    required this.title,
    required this.eyebrow,
    required this.body,
    required this.tiles,
    required this.accent,
  });

  @override
  Widget build(BuildContext context) {
    return _Wave3Section(
      title: title,
      eyebrow: eyebrow,
      body: body,
      child: _ResponsiveGrid(
        children: [
          for (final tile in tiles) _PreviewTile(tile: tile, accent: accent),
        ],
      ),
    );
  }
}

class _PreviewTile extends StatelessWidget {
  final _PreviewTileData tile;
  final Color accent;

  const _PreviewTile({required this.tile, required this.accent});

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
              Container(
                width: 42,
                height: 42,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: accent.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(tile.icon, color: accent, size: 22),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      tile.eyebrow,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: accent,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      tile.title,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              LifeNestStatusBadge(label: tile.statusLabel, color: accent),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            tile.body,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final chip in tile.chips)
                LifeNestStatusBadge(label: chip, color: accent),
            ],
          ),
        ],
      ),
    );
  }
}

class _StatePanelsSection extends StatelessWidget {
  const _StatePanelsSection();

  @override
  Widget build(BuildContext context) {
    return _Wave3Section(
      title: 'Shared states',
      eyebrow: 'Loading, empty, error, offline, locked',
      body:
          'Reusable state previews use LifeNest primitives for community and learning surfaces.',
      child: _ResponsiveGrid(
        minTileWidth: 260,
        children: const [
          _LoadingStatePreview(),
          LifeNestStatePanel.empty(
            title: 'No rooms yet',
            body:
                'When a district has no rooms, show helpful empty copy and keep discovery filters visible.',
            actionLabel: 'Browse courses',
          ),
          LifeNestStatePanel.error(
            title: 'Could not load courses',
            body:
                'Use retry copy without losing the learner context or selected district.',
          ),
          LifeNestStatePanel.offline(
            title: 'Offline mode',
            body:
                'Cached rooms, saved posts, and downloaded lessons remain available as placeholders.',
          ),
          LifeNestStatePanel.locked(
            title: 'Review-gated placeholder',
            body:
                'NextGen, clinical, and crisis surfaces remain locked until review and policy checks pass.',
            actionLabel: 'View policy',
          ),
        ],
      ),
    );
  }
}

class _LoadingStatePreview extends StatelessWidget {
  const _LoadingStatePreview();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const LifeNestStatusBadge(
            label: 'Loading',
            icon: Icons.hourglass_empty_rounded,
          ),
          const SizedBox(height: 16),
          const LifeNestSkeletonBox(height: 18, width: 160),
          const SizedBox(height: 10),
          const LifeNestSkeletonBox(height: 14),
          const SizedBox(height: 8),
          const LifeNestSkeletonBox(height: 14, width: 210),
          const SizedBox(height: 16),
          Text(
            'Skeletons reserve room for district cards, lists, players, and course rows.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _Wave3Section extends StatelessWidget {
  final String title;
  final String eyebrow;
  final String body;
  final Widget child;

  const _Wave3Section({
    required this.title,
    required this.eyebrow,
    required this.body,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          eyebrow,
          style: theme.textTheme.labelMedium?.copyWith(
            color: theme.colorScheme.primary,
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          title,
          style: theme.textTheme.titleLarge?.copyWith(
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          body,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
            height: 1.35,
          ),
        ),
        const SizedBox(height: 14),
        child,
      ],
    );
  }
}

class _ResponsiveGrid extends StatelessWidget {
  final List<Widget> children;
  final double minTileWidth;
  final double spacing;

  const _ResponsiveGrid({
    required this.children,
    this.minTileWidth = 280,
    this.spacing = 12,
  });

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final maxWidth = constraints.maxWidth.isFinite
            ? constraints.maxWidth
            : minTileWidth;
        final columns = (maxWidth / minTileWidth).floor().clamp(1, 3);
        final tileWidth = (maxWidth - (spacing * (columns - 1))) / columns;

        return Wrap(
          spacing: spacing,
          runSpacing: spacing,
          children: [
            for (final child in children)
              SizedBox(width: tileWidth, child: child),
          ],
        );
      },
    );
  }
}

@immutable
class _PreviewTileData {
  final String title;
  final String eyebrow;
  final String body;
  final IconData icon;
  final List<String> chips;
  final String statusLabel;

  const _PreviewTileData({
    required this.title,
    required this.eyebrow,
    required this.body,
    required this.icon,
    required this.chips,
    required this.statusLabel,
  });
}
