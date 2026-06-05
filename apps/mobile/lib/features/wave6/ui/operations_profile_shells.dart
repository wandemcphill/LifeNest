import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import '../../../core/layout/lifenest_breakpoints.dart';
import '../../../core/widgets/lifenest_primitives.dart';

enum Wave6OperationsProfileShellState {
  loaded,
  loading,
  empty,
  error,
  offline,
  locked,
  reviewRequired,
}

class Wave6OperationsProfileShell extends StatelessWidget {
  final LifeNestDistrict activeDistrict;
  final Wave6OperationsProfileShellState state;
  final bool showStateCoverage;

  const Wave6OperationsProfileShell({
    super.key,
    this.activeDistrict = DistrictRegistry.vively,
    this.state = Wave6OperationsProfileShellState.loaded,
    this.showStateCoverage = true,
  });

  static const List<_Wave6Metric> _metrics = [
    _Wave6Metric(
      label: 'Moderation queue',
      value: '18',
      trend: '7 high priority',
      icon: Icons.admin_panel_settings_outlined,
    ),
    _Wave6Metric(
      label: 'Creator applications',
      value: '12',
      trend: '4 need review',
      icon: Icons.assignment_ind_outlined,
    ),
    _Wave6Metric(
      label: 'Orders in motion',
      value: '42',
      trend: '5 waiting on update',
      icon: Icons.local_shipping_outlined,
    ),
    _Wave6Metric(
      label: 'Unread messages',
      value: '9',
      trend: '3 request inbox',
      icon: Icons.mark_chat_unread_outlined,
    ),
  ];

  static const List<_Wave6Feature> _operationsFeatures = [
    _Wave6Feature(
      title: 'Moderation queue',
      subtitle:
          'Reports, flagged uploads, room incidents, and comment actions in one operator surface.',
      status: 'Active shell',
      icon: Icons.shield_outlined,
      district: DistrictRegistry.medSphere,
      details: ['Report triage', 'Action log', 'Room flags'],
    ),
    _Wave6Feature(
      title: 'Safety review placeholder',
      subtitle:
          'Review-gated placeholder only. Safety routing copy stays disabled until policy approval.',
      status: 'Review gate',
      icon: Icons.health_and_safety_outlined,
      district: DistrictRegistry.medSphere,
      details: ['No advice copy', 'Routing pending', 'Audit visible'],
      locked: true,
      reviewRequired: true,
    ),
    _Wave6Feature(
      title: 'Appeals desk',
      subtitle:
          'Member appeals, evidence placeholders, outcome status, and operator notes.',
      status: 'Queued',
      icon: Icons.gavel_outlined,
      district: DistrictRegistry.thriveMen,
      details: ['Timeline', 'Evidence slot', 'Outcome draft'],
    ),
    _Wave6Feature(
      title: 'Admin dashboard',
      subtitle:
          'Role health, policy queues, review records, and system-level review counts.',
      status: 'Admin',
      icon: Icons.dashboard_customize_outlined,
      district: DistrictRegistry.vively,
      details: ['Roles', 'Audit log', 'Policy queues'],
    ),
    _Wave6Feature(
      title: 'Operator dashboard',
      subtitle:
          'Shift queue, handoff notes, workload counters, and service target status.',
      status: 'Operator',
      icon: Icons.support_agent_outlined,
      district: DistrictRegistry.fitCircle,
      details: ['Shift view', 'Handoffs', 'Workload'],
    ),
    _Wave6Feature(
      title: 'Parent account placeholder',
      subtitle:
          'NextGen parent and guardian flows remain locked until child-safety review is complete.',
      status: 'Locked',
      icon: Icons.family_restroom_outlined,
      district: DistrictRegistry.nextGen,
      details: ['NextGen gate', 'Guardian shell', 'No minor data'],
      locked: true,
      reviewRequired: true,
    ),
  ];

  static const List<_Wave6Feature> _profileFeatures = [
    _Wave6Feature(
      title: 'Notifications',
      subtitle:
          'Unread alerts, quiet hours, district updates, and review-needed message states.',
      status: '3 unread',
      icon: Icons.notifications_active_outlined,
      district: DistrictRegistry.vively,
      details: ['Unread', 'Quiet hours', 'Digest'],
    ),
    _Wave6Feature(
      title: 'Settings and profile',
      subtitle:
          'Account details, privacy controls, district preferences, and verification badges.',
      status: 'Profile',
      icon: Icons.manage_accounts_outlined,
      district: DistrictRegistry.thriveMen,
      details: ['Privacy', 'Districts', 'Verification'],
    ),
    _Wave6Feature(
      title: 'Direct messages',
      subtitle:
          'Inbox requests, blocked senders, report entry points, and muted threads.',
      status: 'Inbox',
      icon: Icons.chat_bubble_outline_rounded,
      district: DistrictRegistry.fitCircle,
      details: ['Requests', 'Muted', 'Report'],
    ),
    _Wave6Feature(
      title: 'Saved library',
      subtitle:
          'Saved posts, rooms, courses, storefront items, and offline-ready placeholders.',
      status: 'Saved',
      icon: Icons.bookmarks_outlined,
      district: DistrictRegistry.herbalNest,
      details: ['Posts', 'Rooms', 'Courses'],
    ),
  ];

  static const List<_Wave6Feature> _creatorFeatures = [
    _Wave6Feature(
      title: 'Creator application',
      subtitle:
          'Identity checklist, category fit, review status, and appreciation readiness.',
      status: 'Review',
      icon: Icons.assignment_turned_in_outlined,
      district: DistrictRegistry.vively,
      details: ['Identity', 'Portfolio', 'Appreciation review'],
      tipsReview: true,
      reviewRequired: true,
    ),
    _Wave6Feature(
      title: 'Upload studio',
      subtitle:
          'Media drafts, captions, accessibility checks, and publish review blockers.',
      status: 'Drafts',
      icon: Icons.cloud_upload_outlined,
      district: DistrictRegistry.fitCircle,
      details: ['Media', 'Captions', 'Publish gate'],
    ),
    _Wave6Feature(
      title: 'Course builder',
      subtitle:
          'Course outline, lesson cards, prerequisites, and review-before-publish states.',
      status: 'Builder',
      icon: Icons.menu_book_outlined,
      district: DistrictRegistry.thriveMen,
      details: ['Modules', 'Lessons', 'Review'],
    ),
    _Wave6Feature(
      title: 'Storefront manager',
      subtitle:
          'Catalog drafts, inventory signals, compliance notes, and visibility controls.',
      status: 'Storefront',
      icon: Icons.storefront_outlined,
      district: DistrictRegistry.herbalNest,
      details: ['Catalog', 'Inventory', 'Visibility'],
    ),
    _Wave6Feature(
      title: 'Orders',
      subtitle:
          'Order status, fulfillment notes, refund review, and buyer update previews.',
      status: 'Commerce',
      icon: Icons.receipt_long_outlined,
      district: DistrictRegistry.herbalNest,
      details: ['Fulfillment', 'Refund review', 'Updates'],
    ),
    _Wave6Feature(
      title: 'Reviews',
      subtitle:
          'Product and creator reviews, reply drafts, moderation status, and rating summaries.',
      status: 'Ratings',
      icon: Icons.rate_review_outlined,
      district: DistrictRegistry.medSphere,
      details: ['Replies', 'Moderation', 'Ratings'],
    ),
  ];

  static const List<_Wave6ListItem> _notificationItems = [
    _Wave6ListItem(
      title: 'Room reminder',
      subtitle: 'LifeNest live room starts at 18:00',
      meta: 'Unread',
      icon: Icons.event_available_outlined,
      district: DistrictRegistry.vively,
    ),
    _Wave6ListItem(
      title: 'Creator application update',
      subtitle: 'Portfolio checklist needs one more review item',
      meta: 'Review',
      icon: Icons.assignment_outlined,
      district: DistrictRegistry.thriveMen,
    ),
    _Wave6ListItem(
      title: 'Order status changed',
      subtitle: 'HerbalNest order moved to fulfillment review',
      meta: 'Order',
      icon: Icons.inventory_2_outlined,
      district: DistrictRegistry.herbalNest,
    ),
  ];

  static const List<_Wave6ListItem> _messageItems = [
    _Wave6ListItem(
      title: 'Adaeze Wellness',
      subtitle: 'Shared a course draft for review',
      meta: 'Creator',
      icon: Icons.person_outline,
      district: DistrictRegistry.vively,
    ),
    _Wave6ListItem(
      title: 'Request inbox',
      subtitle: 'Two new message requests need triage',
      meta: 'Requests',
      icon: Icons.mark_email_unread_outlined,
      district: DistrictRegistry.medSphere,
    ),
    _Wave6ListItem(
      title: 'Muted thread',
      subtitle: 'Thread stays visible with mute status',
      meta: 'Muted',
      icon: Icons.notifications_off_outlined,
      district: DistrictRegistry.fitCircle,
    ),
  ];

  static const List<_Wave6ListItem> _savedItems = [
    _Wave6ListItem(
      title: 'Course: creator room hosting',
      subtitle: 'Saved from ThriveMen workspace',
      meta: 'Course',
      icon: Icons.play_lesson_outlined,
      district: DistrictRegistry.thriveMen,
    ),
    _Wave6ListItem(
      title: 'Replay: form reset',
      subtitle: 'Offline-ready placeholder',
      meta: 'Replay',
      icon: Icons.replay_outlined,
      district: DistrictRegistry.fitCircle,
    ),
    _Wave6ListItem(
      title: 'Storefront item',
      subtitle: 'Saved catalog draft awaiting review',
      meta: 'Store',
      icon: Icons.shopping_bag_outlined,
      district: DistrictRegistry.herbalNest,
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final breakpoint = LifeNestBreakpoints.fromWidth(constraints.maxWidth);
        final columns = breakpoint.contentColumns;

        return SafeArea(
          top: false,
          child: ListView(
            key: const ValueKey('wave6-operations-profile-scroll'),
            padding: EdgeInsets.fromLTRB(
              breakpoint.horizontalPadding,
              24,
              breakpoint.horizontalPadding,
              112,
            ),
            children: [
              _Wave6Header(activeDistrict: activeDistrict),
              const SizedBox(height: 16),
              if (state == Wave6OperationsProfileShellState.offline) ...[
                const LifeNestOfflineBanner(
                  label: 'Offline preview - cached operations remain visible.',
                ),
                const SizedBox(height: 16),
              ],
              _Wave6StatePreview(state: state),
              const SizedBox(height: 24),
              _MetricGrid(metrics: _metrics, columns: columns),
              const SizedBox(height: 24),
              const _SensitiveReviewBand(),
              const SizedBox(height: 24),
              _Wave6FeatureSection(
                title: 'Operations and Safety',
                subtitle:
                    'Moderation, appeals, safety placeholders, and admin/operator views.',
                features: _operationsFeatures,
                columns: columns,
              ),
              const SizedBox(height: 24),
              _Wave6FeatureSection(
                title: 'Profile and Messaging',
                subtitle:
                    'Notifications, settings, direct messages, and saved library surfaces.',
                features: _profileFeatures,
                columns: columns,
              ),
              const SizedBox(height: 24),
              _Wave6SplitSection(
                leftTitle: 'Notification Center',
                leftItems: _notificationItems,
                rightTitle: 'Direct Messages',
                rightItems: _messageItems,
                columns: columns,
              ),
              const SizedBox(height: 24),
              _Wave6ListPanel(title: 'Saved Library', items: _savedItems),
              const SizedBox(height: 24),
              _Wave6FeatureSection(
                title: 'Creator and Commerce',
                subtitle:
                    'Applications, uploads, courses, storefronts, orders, and reviews.',
                features: _creatorFeatures,
                columns: columns,
              ),
              if (showStateCoverage) ...[
                const SizedBox(height: 24),
                _StateCoverageGrid(columns: columns),
              ],
            ],
          ),
        );
      },
    );
  }
}

class _Wave6Header extends StatelessWidget {
  final LifeNestDistrict activeDistrict;

  const _Wave6Header({required this.activeDistrict});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final districtColor = Color(activeDistrict.primaryColorValue);

    return LifeNestSurfaceCard(
      backgroundColor: Color(activeDistrict.softColorValue),
      borderColor: districtColor.withValues(alpha: 0.28),
      child: Row(
        children: [
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(
              color: districtColor,
              borderRadius: BorderRadius.circular(8),
            ),
            child: const Icon(Icons.workspaces_outline, color: Colors.white),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Wave 6 Operations',
                  style: theme.textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Static UI shell for profile tools, moderation, creator commerce, and review-gated surfaces.',
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          LifeNestStatusBadge(
            label: activeDistrict.label,
            icon: Icons.circle,
            color: districtColor,
          ),
        ],
      ),
    );
  }
}

class _Wave6StatePreview extends StatelessWidget {
  final Wave6OperationsProfileShellState state;

  const _Wave6StatePreview({required this.state});

  @override
  Widget build(BuildContext context) {
    return switch (state) {
      Wave6OperationsProfileShellState.loaded => const _LoadedStatePreview(),
      Wave6OperationsProfileShellState.loading => const _LoadingPreviewCard(),
      Wave6OperationsProfileShellState.empty => const LifeNestStatePanel.empty(
        title: 'No operations yet',
        body:
            'Wave 6 sections stay visible while the queue waits for preview data.',
        actionLabel: 'Refresh shell',
      ),
      Wave6OperationsProfileShellState.error => const LifeNestStatePanel.error(
        title: 'Operations failed to load',
        body:
            'The static shell keeps the retry state isolated from the rest of the app.',
      ),
      Wave6OperationsProfileShellState.offline =>
        const LifeNestStatePanel.offline(
          body:
              'Cached notifications, saved items, and review queues remain visible.',
        ),
      Wave6OperationsProfileShellState.locked => const LifeNestStatePanel.locked(
        title: 'Operations locked',
        body:
            'Access-controlled tools show a locked state before roles are approved.',
      ),
      Wave6OperationsProfileShellState.reviewRequired =>
        const LifeNestStatePanel.locked(
          icon: Icons.rule_outlined,
          title: 'Review required',
          body:
              'Sensitive safety and parent surfaces remain placeholders until review is approved.',
        ),
    };
  }
}

class _LoadedStatePreview extends StatelessWidget {
  const _LoadedStatePreview();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Row(
        children: [
          const Icon(Icons.task_alt_rounded, color: Color(0xFF2E7D32)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Preview shell ready',
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'All Wave 6 operations and profile surfaces are represented with static content.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          const LifeNestStatusBadge(
            label: 'Loaded',
            icon: Icons.check_circle_outline_rounded,
            color: Color(0xFF2E7D32),
          ),
        ],
      ),
    );
  }
}

class _MetricGrid extends StatelessWidget {
  final List<_Wave6Metric> metrics;
  final int columns;

  const _MetricGrid({required this.metrics, required this.columns});

  @override
  Widget build(BuildContext context) {
    return _ResponsiveWrap(
      columns: columns,
      children: [
        for (final metric in metrics)
          LifeNestStatCard(
            label: metric.label,
            value: metric.value,
            trend: metric.trend,
            icon: metric.icon,
          ),
      ],
    );
  }
}

class _SensitiveReviewBand extends StatelessWidget {
  const _SensitiveReviewBand();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFFFBEB),
      borderColor: const Color(0xFFF59E0B).withValues(alpha: 0.34),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.rule_folder_outlined, color: Color(0xFFB45309)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Review-gated surfaces',
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Safety and parent/NextGen features are placeholders only. They do not include clinical advice, urgent-safety instructions, or minor account setup flows.',
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          const LifeNestStatusBadge(
            label: 'Review required',
            icon: Icons.lock_outline_rounded,
            color: Color(0xFFB45309),
          ),
        ],
      ),
    );
  }
}

class _Wave6FeatureSection extends StatelessWidget {
  final String title;
  final String subtitle;
  final List<_Wave6Feature> features;
  final int columns;

  const _Wave6FeatureSection({
    required this.title,
    required this.subtitle,
    required this.features,
    required this.columns,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _SectionHeader(title: title, subtitle: subtitle),
        const SizedBox(height: 12),
        _ResponsiveWrap(
          columns: columns,
          children: [
            for (final feature in features)
              _Wave6FeatureCard(feature: feature, theme: theme),
          ],
        ),
      ],
    );
  }
}

class _Wave6FeatureCard extends StatelessWidget {
  final _Wave6Feature feature;
  final ThemeData theme;

  const _Wave6FeatureCard({required this.feature, required this.theme});

  @override
  Widget build(BuildContext context) {
    final districtColor = Color(feature.district.primaryColorValue);
    final softColor = Color(feature.district.softColorValue);
    final tone = feature.locked ? const Color(0xFF71717A) : districtColor;

    return LifeNestSurfaceCard(
      backgroundColor: feature.locked ? const Color(0xFFF4F4F5) : null,
      borderColor: feature.reviewRequired
          ? const Color(0xFFB45309).withValues(alpha: 0.36)
          : null,
      onTap: feature.locked ? null : () {},
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: feature.locked ? const Color(0xFFE4E4E7) : softColor,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(
                  feature.locked ? Icons.lock_outline_rounded : feature.icon,
                  color: tone,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    LifeNestStatusBadge(
                      label: feature.status,
                      color: tone,
                      icon: feature.locked
                          ? Icons.lock_outline_rounded
                          : Icons.circle,
                    ),
                    if (feature.reviewRequired)
                      const LifeNestStatusBadge(
                        label: 'Review required',
                        icon: Icons.rule_outlined,
                        color: Color(0xFFB45309),
                      ),
                    if (feature.tipsReview)
                      const LifeNestStatusBadge(
                        label: 'Appreciation review',
                        icon: Icons.payments_outlined,
                        color: Color(0xFF7C3AED),
                      ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            feature.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            feature.subtitle,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final detail in feature.details)
                _DetailPill(label: detail, color: districtColor),
            ],
          ),
        ],
      ),
    );
  }
}

class _Wave6SplitSection extends StatelessWidget {
  final String leftTitle;
  final List<_Wave6ListItem> leftItems;
  final String rightTitle;
  final List<_Wave6ListItem> rightItems;
  final int columns;

  const _Wave6SplitSection({
    required this.leftTitle,
    required this.leftItems,
    required this.rightTitle,
    required this.rightItems,
    required this.columns,
  });

  @override
  Widget build(BuildContext context) {
    if (columns == 1) {
      return Column(
        children: [
          _Wave6ListPanel(title: leftTitle, items: leftItems),
          const SizedBox(height: 12),
          _Wave6ListPanel(title: rightTitle, items: rightItems),
        ],
      );
    }

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: _Wave6ListPanel(title: leftTitle, items: leftItems),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: _Wave6ListPanel(title: rightTitle, items: rightItems),
        ),
      ],
    );
  }
}

class _Wave6ListPanel extends StatelessWidget {
  final String title;
  final List<_Wave6ListItem> items;

  const _Wave6ListPanel({required this.title, required this.items});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: theme.textTheme.titleLarge?.copyWith(
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 12),
          for (final item in items) ...[
            _Wave6ListRow(item: item),
            if (item != items.last) const Divider(height: 18),
          ],
        ],
      ),
    );
  }
}

class _Wave6ListRow extends StatelessWidget {
  final _Wave6ListItem item;

  const _Wave6ListRow({required this.item});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final districtColor = Color(item.district.primaryColorValue);

    return Row(
      children: [
        Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: Color(item.district.softColorValue),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(item.icon, color: districtColor, size: 20),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 4),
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
        const SizedBox(width: 8),
        LifeNestStatusBadge(label: item.meta, color: districtColor),
      ],
    );
  }
}

class _StateCoverageGrid extends StatelessWidget {
  final int columns;

  const _StateCoverageGrid({required this.columns});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const _SectionHeader(
          title: 'State Coverage',
          subtitle:
              'Loading, empty, error, offline, locked, and review-required shells.',
        ),
        const SizedBox(height: 12),
        _ResponsiveWrap(
          columns: columns,
          children: const [
            _LoadingPreviewCard(),
            LifeNestStatePanel.empty(
              title: 'No saved items',
              body:
                  'Empty libraries keep actions calm while content is unavailable.',
              actionLabel: 'Browse library',
            ),
            LifeNestStatePanel.error(
              title: 'Panel failed',
              body:
                  'Operators can retry a single Wave 6 panel without replacing the shell.',
            ),
            LifeNestStatePanel.offline(
              body:
                  'Cached messages, saved items, and moderation previews stay available.',
            ),
            LifeNestStatePanel.locked(
              title: 'Role locked',
              body:
                  'Admin, operator, and commerce controls wait for permission checks.',
            ),
            LifeNestStatePanel.locked(
              icon: Icons.rule_outlined,
              title: 'Review required',
              body:
                  'Safety and parent placeholders stay disabled until approved.',
            ),
          ],
        ),
      ],
    );
  }
}

class _LoadingPreviewCard extends StatelessWidget {
  const _LoadingPreviewCard();

  @override
  Widget build(BuildContext context) {
    return const LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LifeNestSkeletonBox(height: 118),
          SizedBox(height: 12),
          LifeNestSkeletonBox(width: 164, height: 18),
          SizedBox(height: 8),
          LifeNestSkeletonBox(height: 14),
          SizedBox(height: 8),
          LifeNestSkeletonBox(width: 220, height: 14),
        ],
      ),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  final String title;
  final String subtitle;

  const _SectionHeader({required this.title, required this.subtitle});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: theme.textTheme.titleLarge?.copyWith(
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          subtitle,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}

class _DetailPill extends StatelessWidget {
  final String label;
  final Color color;

  const _DetailPill({required this.label, required this.color});

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.08),
        border: Border.all(color: color.withValues(alpha: 0.2)),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Text(
          label,
          style: TextStyle(
            color: color,
            fontSize: 12,
            fontWeight: FontWeight.w800,
          ),
        ),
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

class _Wave6Metric {
  final String label;
  final String value;
  final String trend;
  final IconData icon;

  const _Wave6Metric({
    required this.label,
    required this.value,
    required this.trend,
    required this.icon,
  });
}

class _Wave6Feature {
  final String title;
  final String subtitle;
  final String status;
  final IconData icon;
  final LifeNestDistrict district;
  final List<String> details;
  final bool locked;
  final bool reviewRequired;
  final bool tipsReview;

  const _Wave6Feature({
    required this.title,
    required this.subtitle,
    required this.status,
    required this.icon,
    required this.district,
    required this.details,
    this.locked = false,
    this.reviewRequired = false,
    this.tipsReview = false,
  });
}

class _Wave6ListItem {
  final String title;
  final String subtitle;
  final String meta;
  final IconData icon;
  final LifeNestDistrict district;

  const _Wave6ListItem({
    required this.title,
    required this.subtitle,
    required this.meta,
    required this.icon,
    required this.district,
  });
}
