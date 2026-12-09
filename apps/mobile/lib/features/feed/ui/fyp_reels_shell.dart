import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/nestreel_repository.dart';
import '../gesture/nestreel_gesture_spine.dart';
import '../widgets/ai_confidence_notice.dart';

class FypReelsShell extends StatefulWidget {
  const FypReelsShell({
    super.key,
    this.repository,
    this.activeCategory = 'vively',
    this.actionIdempotencyKeyGenerator,
    this.followingMode = false,
    this.allowCatalogPreview = false,
    this.onSearchPressed,
    this.onNotificationsPressed,
  });

  final NestReelRepository? repository;
  final String activeCategory;
  final NestReelIdempotencyKeyGenerator? actionIdempotencyKeyGenerator;
  final VoidCallback? onSearchPressed;
  final VoidCallback? onNotificationsPressed;

  /// Following stays empty until a follow graph exists. It does not reuse
  /// the ranked For You feed.
  final bool followingMode;

  /// Catalog/test-only static posts. Live AppShell paths keep this false.
  final bool allowCatalogPreview;

  static final List<NestReelCategoryNode> _spineCategories =
      NestReelFeedContinuity.categories
          .map(
            (category) => NestReelCategoryNode(
              id: category.id,
              label: category.label,
              previousCategoryId: category.previousCategoryId,
              nextCategoryId: category.nextCategoryId,
            ),
          )
          .toList(growable: false);

  static const List<FypPreviewPost> _posts = [
    FypPreviewPost(
      creator: 'Adaeze Wellness',
      district: 'Lagos Island',
      title: 'Daily hydration check-in',
      body: 'Static creator prompt for daily routine tracking and comments.',
      category: 'Wellness',
      variantLabel: 'Wellness preview',
      variantIcon: Icons.spa_outlined,
      accent: Color(0xFF0F766E),
      icon: Icons.water_drop_outlined,
      stats: 'Daily care check-in',
      chips: ['Care feed', 'Muted by default', 'Captions on'],
    ),
    FypPreviewPost(
      creator: 'Dr. Sola Preview',
      district: 'Ikeja',
      title: 'Ask before the live room',
      body: 'Review-gated professional content placeholder with neutral copy.',
      category: 'Room',
      variantLabel: 'Live preview',
      variantIcon: Icons.live_tv_outlined,
      accessLabel: 'Guest Q&A preview',
      accent: Color(0xFF0369A1),
      icon: Icons.forum_outlined,
      stats: 'Professional preview',
      chips: ['Live preview', 'Captions on', 'Guest view'],
    ),
    FypPreviewPost(
      creator: 'LifeNest Creator Desk',
      district: 'Creator tools',
      title: 'Appreciation readiness',
      body: 'Preview card for creator appreciation readiness checks.',
      category: 'Appreciation',
      variantLabel: 'Policy-paused preview',
      variantIcon: Icons.volunteer_activism_outlined,
      accessLabel: 'Creator appreciation',
      accent: Color(0xFF7C3AED),
      icon: Icons.volunteer_activism_outlined,
      stats: 'Creator preview',
      chips: ['Appreciation preview', 'Policy review', 'No offline queue'],
    ),
  ];

  static const List<ReelPreview> _reels = [
    ReelPreview(
      title: '30 sec reset',
      creator: 'Wellness Studio',
      label: 'Wellness',
      variantLabel: 'Static',
      semanticVariantLabel: 'Static preview',
      color: Color(0xFF134E4A),
      icon: Icons.self_improvement_outlined,
    ),
    ReelPreview(
      title: 'Creator appreciation note',
      creator: 'LifeNest Appreciation',
      label: 'Appreciation',
      variantLabel: 'Policy paused',
      color: Color(0xFF7C3AED),
      icon: Icons.favorite_outline,
    ),
    ReelPreview(
      title: 'Parent flow placeholder',
      creator: 'NextGen Preview',
      label: 'Placeholder',
      variantLabel: 'Locked',
      locked: true,
      color: Color(0xFFB45309),
      icon: Icons.child_care_outlined,
    ),
  ];

  @override
  State<FypReelsShell> createState() => _FypReelsShellState();
}

class _FypReelsShellState extends State<FypReelsShell> {
  Future<NestReelFeedResponse>? _feedFuture;
  final Map<String, _NestReelActionFeedback> _actionFeedbackByReel = {};
  final Map<String, NestReelActionAttempt> _actionAttemptsByKey = {};
  final Set<String> _pendingActionKeys = {};
  final Set<String> _safetyBlockedActionKeys = {};

  @override
  void initState() {
    super.initState();
    _feedFuture = _loadFeed();
  }

  @override
  void didUpdateWidget(FypReelsShell oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.repository != widget.repository ||
        oldWidget.activeCategory != widget.activeCategory ||
        oldWidget.followingMode != widget.followingMode) {
      _feedFuture = _loadFeed();
      _actionFeedbackByReel.clear();
      _actionAttemptsByKey.clear();
      _pendingActionKeys.clear();
      _safetyBlockedActionKeys.clear();
    }
  }

  Future<NestReelFeedResponse>? _loadFeed() {
    if (widget.followingMode) {
      return null;
    }

    final repository = widget.repository;
    if (repository == null) {
      return null;
    }

    return repository.fetchFeed(category: widget.activeCategory);
  }

  @override
  Widget build(BuildContext context) {
    if (widget.followingMode) {
      return _followingFeed();
    }

    final feedFuture = _feedFuture;

    if (feedFuture == null) {
      return _buildScaffold(context);
    }

    return FutureBuilder<NestReelFeedResponse>(
      future: feedFuture,
      builder: (context, snapshot) {
        final response = snapshot.data;

        return _buildScaffold(
          context,
          response: response,
          loading: snapshot.connectionState != ConnectionState.done,
          offline:
              snapshot.hasError || (response?.usesOfflineResilience ?? false),
        );
      },
    );
  }

  Widget _followingFeed() {
    final unavailable = widget.repository == null;
    return Scaffold(
      backgroundColor: const Color(0xFFF6F6F2),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: [
            const LifeNestPageHeader(
              title: 'Following',
              line: 'Stories from people you follow.',
            ),
            const SizedBox(height: 16),
            LifeNestStatusMessage(
              title: unavailable
                  ? 'Following unavailable'
                  : 'No followed stories',
              body: unavailable
                  ? 'The following feed needs a NestReel repository. Ranked For You stories stay off this route.'
                  : 'Nothing from people you follow is available yet. This route does not reuse the ranked For You feed.',
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildScaffold(
    BuildContext context, {
    NestReelFeedResponse? response,
    bool loading = false,
    bool offline = false,
  }) {
    final theme = Theme.of(context);
    final posts = _postsFromResponse(response);
    final reels = _reelsFromResponse(response);
    if (widget.repository != null && response?.isFallback == true) {
      final empty = response!.fallbackReason == 'empty_feed';
      return Scaffold(
        backgroundColor: const Color(0xFFF6F6F2),
        body: LifeNestStatusMessage(
          title: empty ? 'No stories yet' : 'Feed unavailable',
          body: empty
              ? 'The feed returned no story to save.'
              : 'The feed could not be loaded.',
        ),
      );
    }
    if (posts.isEmpty) {
      if (loading) {
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      }
      return Scaffold(
        backgroundColor: const Color(0xFFF6F6F2),
        body: LifeNestStatusMessage(
          title: widget.repository == null
              ? 'Feed unavailable'
              : (offline ? 'Feed unavailable' : 'No stories yet'),
          body: widget.repository == null
              ? 'The live feed needs a NestReel repository. Static preview posts stay off this path.'
              : (offline
                    ? 'The feed could not be loaded.'
                    : 'The feed returned no story to save.'),
        ),
      );
    }

    return Scaffold(
      backgroundColor: const Color(0xFFF6F6F2),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 20),
          children: [
            _FeedHeader(
              response: response,
              onSearchPressed: widget.onSearchPressed,
              onNotificationsPressed: widget.onNotificationsPressed,
            ),
            const SizedBox(height: 16),
            _ModeTabs(theme: theme),
            const SizedBox(height: 12),
            NestReelGestureSpine(
              categories: FypReelsShell._spineCategories,
              itemCounts: _spineItemCounts(
                response: response,
                fallbackReelCount: reels.length,
              ),
              initialCategoryId: widget.activeCategory,
              builder: (context, snapshot) {
                return NestReelGestureStatusPanel(
                  snapshot: snapshot,
                  accent: _categoryAccent(snapshot.activeCategoryId),
                );
              },
            ),
            if (widget.repository != null ||
                response != null ||
                loading ||
                offline) ...[
              const SizedBox(height: 12),
              _NestReelContinuityBanner(
                response: response,
                loading: loading,
                offline: offline,
                activeCategory: widget.activeCategory,
              ),
            ],
            const SizedBox(height: 18),
            FypFeatureCard(
              post: posts.first,
              actionRail: _NestReelActionRail(
                post: posts.first,
                feedback: _feedbackForPost(posts.first),
                pendingAction: _pendingActionForPost(posts.first),
                safetyBlockedActions: _safetyBlockedActionsForPost(posts.first),
                onAction: _canRecordActions(posts.first)
                    ? (action) => _recordAction(posts.first, action)
                    : null,
              ),
            ),
            const SizedBox(height: 14),
            _SectionTitle(theme: theme, title: 'Reels'),
            const SizedBox(height: 12),
            SizedBox(
              height: 264,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemBuilder: (context, index) {
                  return ReelPreviewCard(reel: reels[index]);
                },
                separatorBuilder: (context, index) => const SizedBox(width: 12),
                itemCount: reels.length,
              ),
            ),
            const SizedBox(height: 18),
            _SectionTitle(theme: theme, title: 'More Care Topics'),
            const SizedBox(height: 12),
            for (final post in posts.skip(1)) ...[
              FypCompactCard(post: post),
              const SizedBox(height: 12),
            ],
            CreatorAppreciationPreviewCard(post: posts.last),
            if (widget.repository == null) ...[
              const SizedBox(height: 18),
              _SectionTitle(theme: theme, title: 'Care Feed States'),
              const SizedBox(height: 12),
              const _FypStatePreviewGrid(),
            ],
          ],
        ),
      ),
    );
  }

  List<FypPreviewPost> _postsFromResponse(NestReelFeedResponse? response) {
    final items = response?.items ?? const <NestReelFeedItem>[];
    if (items.isEmpty) {
      if (widget.repository == null && widget.allowCatalogPreview) {
        return FypReelsShell._posts;
      }
      return const <FypPreviewPost>[];
    }

    return items
        .map((item) => _postFromItem(item, fallback: response!.isFallback))
        .toList(growable: false);
  }

  List<ReelPreview> _reelsFromResponse(NestReelFeedResponse? response) {
    final items = response?.items ?? const <NestReelFeedItem>[];
    if (items.isEmpty) {
      if (widget.repository == null && widget.allowCatalogPreview) {
        return FypReelsShell._reels;
      }
      return const <ReelPreview>[];
    }

    return items
        .map((item) => _reelFromItem(item, fallback: response!.isFallback))
        .toList(growable: false);
  }

  Map<String, int> _spineItemCounts({
    required NestReelFeedResponse? response,
    required int fallbackReelCount,
  }) {
    final counts = <String, int>{
      for (final category in FypReelsShell._spineCategories) category.id: 0,
    };

    for (final item in response?.items ?? const <NestReelFeedItem>[]) {
      final count = counts[item.category];
      if (count != null) {
        counts[item.category] = count + 1;
      }
    }

    final activeCount = counts[widget.activeCategory];
    if (activeCount != null) {
      counts[widget.activeCategory] = activeCount < fallbackReelCount
          ? fallbackReelCount
          : activeCount;
    }

    return {
      for (final entry in counts.entries)
        entry.key: entry.value < 1 ? 1 : entry.value,
    };
  }

  FypPreviewPost _postFromItem(NestReelFeedItem item, {bool fallback = false}) {
    final categoryLabel = _categoryLabel(item.category);
    final adjacentLabel = _categoryLabel(item.adjacentCategory);

    return FypPreviewPost(
      creator: item.creator.displayName,
      district: categoryLabel,
      title: item.title,
      body: item.caption,
      category: fallback ? 'Offline NestReel' : 'NestReel',
      variantLabel: fallback
          ? 'Offline fallback'
          : item.moderation.publicLabel.isEmpty
          ? 'Trust reviewed'
          : item.moderation.publicLabel,
      variantIcon: item.moderation.healthClaimReviewRequired
          ? Icons.health_and_safety_outlined
          : Icons.verified_outlined,
      accessLabel: 'Care context available',
      accent: _toneColor(item.thumbnailTone),
      icon: _categoryIcon(item.category),
      stats: fallback
          ? '${item.durationSeconds}s cached care continuity'
          : '${item.durationSeconds}s care reel',
      chips: [
        'Topic: $categoryLabel',
        'Related: $adjacentLabel',
        if (fallback) 'Offline continuity' else 'Care context reviewed',
        if (item.professionalEscalationAvailable)
          'Professional review available',
      ],
      reelId: fallback ? null : item.id,
      aiConfidence: item.aiConfidence,
      professionalEscalationAvailable: item.professionalEscalationAvailable,
      aiSafetySignals: [
        if (fallback) 'Local fallback continuity',
        if (item.creator.verified) 'Verified creator',
        if (item.moderation.healthClaimReviewRequired) 'Care review active',
        if (item.moderation.amplificationAllowed)
          'Safety reviewed'
        else
          'Safety review active',
      ],
    );
  }

  ReelPreview _reelFromItem(NestReelFeedItem item, {bool fallback = false}) {
    return ReelPreview(
      title: item.title,
      creator: item.creator.displayName,
      label: _categoryLabel(item.category),
      variantLabel: fallback ? 'Offline' : 'Reviewed',
      semanticVariantLabel: fallback
          ? 'Saved care continuity preview'
          : 'Reviewed care preview',
      color: _toneColor(item.thumbnailTone),
      icon: _categoryIcon(item.category),
      locked: !item.moderation.amplificationAllowed,
    );
  }

  String _categoryLabel(String category) {
    return NestReelFeedContinuity.categoryLabel(category);
  }

  IconData _categoryIcon(String category) {
    return switch (category) {
      'thrivemen' => Icons.self_improvement_outlined,
      'nextgen' => Icons.school_outlined,
      'medsphere' => Icons.local_hospital_outlined,
      'herbalnest' => Icons.eco_outlined,
      'fitcircle' => Icons.directions_run_outlined,
      _ => Icons.spa_outlined,
    };
  }

  Color _toneColor(String tone) {
    return switch (tone) {
      'sky' || 'blue' => const Color(0xFF0369A1),
      'indigo' => const Color(0xFF4338CA),
      'amber' => const Color(0xFFB45309),
      'green' => const Color(0xFF15803D),
      'teal' => const Color(0xFF0F766E),
      'red' => const Color(0xFFB91C1C),
      _ => const Color(0xFF134E4A),
    };
  }

  Color _categoryAccent(String category) {
    return switch (category) {
      'fitcircle' => const Color(0xFF15803D),
      'thrivemen' => const Color(0xFF134E4A),
      'medsphere' => const Color(0xFF0369A1),
      'herbalnest' => const Color(0xFF0F766E),
      'nextgen' => const Color(0xFFB45309),
      _ => const Color(0xFF0F766E),
    };
  }

  bool _canRecordActions(FypPreviewPost post) {
    return widget.repository != null && post.reelId != null;
  }

  _NestReelActionFeedback? _feedbackForPost(FypPreviewPost post) {
    final reelId = post.reelId;
    if (reelId == null) {
      return null;
    }

    return _actionFeedbackByReel[reelId];
  }

  String? _pendingActionForPost(FypPreviewPost post) {
    final reelId = post.reelId;
    if (reelId == null) {
      return null;
    }

    for (final action in _NestReelActionSpec.all) {
      if (_pendingActionKeys.contains(_actionKey(reelId, action.apiValue))) {
        return action.apiValue;
      }
    }

    return null;
  }

  Set<String> _safetyBlockedActionsForPost(FypPreviewPost post) {
    final reelId = post.reelId;
    if (reelId == null) {
      return const <String>{};
    }

    return {
      for (final action in _NestReelActionSpec.all)
        if (_safetyBlockedActionKeys.contains(
          _actionKey(reelId, action.apiValue),
        ))
          action.apiValue,
    };
  }

  Future<void> _recordAction(
    FypPreviewPost post,
    _NestReelActionSpec action,
  ) async {
    final repository = widget.repository;
    final reelId = post.reelId;
    if (repository == null || reelId == null) {
      return;
    }

    final actionKey = _actionKey(reelId, action.apiValue);
    if (_pendingActionKeys.contains(actionKey) ||
        _safetyBlockedActionKeys.contains(actionKey)) {
      return;
    }
    final attempt =
        _actionAttemptsByKey[actionKey] ??
        NestReelActionAttempt.create(
          reelId: reelId,
          action: action.apiValue,
          keyGenerator: widget.actionIdempotencyKeyGenerator,
        );

    setState(() {
      _actionAttemptsByKey[actionKey] = attempt;
      _pendingActionKeys.add(actionKey);
    });

    try {
      final result = await repository.recordAction(
        reelId,
        action: action.apiValue,
        amount: action.amount,
        attempt: attempt,
      );
      if (!mounted) {
        return;
      }

      setState(() {
        _actionAttemptsByKey.remove(actionKey);
        if (result.accepted) {
          _safetyBlockedActionKeys.remove(actionKey);
        } else {
          _safetyBlockedActionKeys.add(actionKey);
        }
        _actionFeedbackByReel[reelId] = _NestReelActionFeedback.fromResult(
          action,
          result,
        );
      });
    } catch (_) {
      if (!mounted) {
        return;
      }

      setState(() {
        _actionFeedbackByReel[reelId] = _NestReelActionFeedback.unavailable(
          action,
        );
      });
    } finally {
      if (mounted) {
        setState(() {
          _pendingActionKeys.remove(actionKey);
        });
      }
    }
  }

  String _actionKey(String reelId, String action) {
    return '$reelId:$action';
  }
}

class FypFeatureCard extends StatelessWidget {
  const FypFeatureCard({required this.post, this.actionRail, super.key});

  final FypPreviewPost post;
  final Widget? actionRail;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label: post.semanticLabel,
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          border: Border.all(color: const Color(0xFFE0E7E3)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                _AvatarTile(color: post.accent, icon: post.icon),
                const SizedBox(width: 12),
                Expanded(
                  child: _PostIdentity(theme: theme, post: post),
                ),
                IconButton(
                  tooltip: 'More',
                  onPressed: () {
                    ScaffoldMessenger.maybeOf(context)?.showSnackBar(
                      SnackBar(
                        content: Text('Options for "${post.title}" are available on live posts.'),
                      ),
                    );
                  },
                  icon: const Icon(Icons.more_horiz),
                ),
              ],
            ),
            const SizedBox(height: 16),
            AspectRatio(
              aspectRatio: 16 / 9,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: post.accent,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Stack(
                  children: [
                    Positioned(
                      left: 16,
                      top: 16,
                      child: Icon(post.icon, color: Colors.white, size: 40),
                    ),
                    const Positioned(
                      right: 16,
                      top: 16,
                      child: _LightChip(label: 'Static preview'),
                    ),
                    Positioned(
                      left: 16,
                      right: 16,
                      bottom: 16,
                      child: Text(
                        post.title,
                        style: theme.textTheme.headlineSmall?.copyWith(
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
            const _MediaControlBar(),
            const SizedBox(height: 10),
            _VariantStatusRow(post: post),
            const SizedBox(height: 10),
            _ChipWrap(chips: post.chips),
            if (post.aiConfidence != null) ...[
              const SizedBox(height: 12),
              _NestReelHoldInsightPanel(post: post),
            ],
            const SizedBox(height: 14),
            Text(
              post.body,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF5F6F69),
              ),
            ),
            if (post.aiConfidence != null) ...[
              const SizedBox(height: 12),
              NestReelAiConfidenceNotice(
                confidence: post.aiConfidence!,
                professionalEscalationAvailable:
                    post.professionalEscalationAvailable,
                signals: post.aiSafetySignals,
              ),
            ],
            const SizedBox(height: 12),
            actionRail ?? _NestReelActionRail(post: post),
          ],
        ),
      ),
    );
  }
}

class _NestReelHoldInsightPanel extends StatelessWidget {
  const _NestReelHoldInsightPanel({required this.post});

  final FypPreviewPost post;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final safetySignals = post.aiSafetySignals.isEmpty
        ? const ['Creator trust', 'Moderation checked', 'Care context reviewed']
        : post.aiSafetySignals.take(3).toList(growable: false);

    return Semantics(
      container: true,
      label:
          'NestReel care context panel for ${post.title}, educational context only, professional review ${post.professionalEscalationAvailable ? 'available' : 'unavailable'}',
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFFF7FAF8),
          border: Border.all(color: const Color(0xFFCFE7DD)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.touch_app_outlined,
                    color: Color(0xFF0F766E),
                    size: 20,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Hold for care context',
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: const Color(0xFF10201D),
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          'Educational context only. This panel does not diagnose or prescribe.',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: const Color(0xFF4B5F58),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  const _DarkTextChip(label: 'Care context'),
                  const _DarkTextChip(label: 'Safety reviewed'),
                  const _DarkTextChip(label: 'Save to Health Vault'),
                  if (post.professionalEscalationAvailable)
                    const _DarkTextChip(label: 'Professional review available'),
                ],
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final signal in safetySignals)
                    _DarkTextChip(label: signal),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class FypCompactCard extends StatelessWidget {
  const FypCompactCard({required this.post, super.key});

  final FypPreviewPost post;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label: post.semanticLabel,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.white,
          border: Border.all(color: const Color(0xFFE0E7E3)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _AvatarTile(color: post.accent, icon: post.icon),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _PostIdentity(theme: theme, post: post),
                  const SizedBox(height: 8),
                  Text(
                    post.body,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: const Color(0xFF5F6F69),
                    ),
                  ),
                  const SizedBox(height: 10),
                  _VariantStatusRow(post: post),
                  const SizedBox(height: 10),
                  _ChipWrap(chips: post.chips),
                ],
              ),
            ),
            IconButton(
              tooltip: 'Save',
              onPressed: () {
                ScaffoldMessenger.maybeOf(context)?.showSnackBar(
                  SnackBar(
                    content: Text('Open "${post.title}" from the live feed to save to Health Vault.'),
                  ),
                );
              },
              icon: const Icon(Icons.bookmark_border),
            ),
          ],
        ),
      ),
    );
  }
}

class ReelPreviewCard extends StatelessWidget {
  const ReelPreviewCard({required this.reel, super.key});

  final ReelPreview reel;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      enabled: !reel.locked,
      label: reel.semanticLabel,
      child: SizedBox(
        width: 152,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: reel.color,
            borderRadius: BorderRadius.circular(8),
          ),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(child: _LightChip(label: reel.variantLabel)),
                    const SizedBox(width: 8),
                    SizedBox.square(
                      dimension: 34,
                      child: IconButton(
                        tooltip: reel.locked
                            ? 'Locked guest preview'
                            : 'Play muted preview',
                        onPressed: reel.locked ? null : () {},
                        padding: EdgeInsets.zero,
                        style: IconButton.styleFrom(
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        ),
                        icon: Icon(
                          reel.locked
                              ? Icons.lock_outline_rounded
                              : Icons.play_arrow,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ],
                ),
                const Spacer(),
                Icon(reel.icon, color: Colors.white, size: 32),
                const SizedBox(height: 10),
                Text(
                  reel.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  reel.creator,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    _LightChip(label: reel.label),
                    const _LightChip(label: 'Muted'),
                    const _LightChip(label: 'CC'),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class CreatorAppreciationPreviewCard extends StatelessWidget {
  const CreatorAppreciationPreviewCard({required this.post, super.key});

  final FypPreviewPost post;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      label: post.semanticLabel,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: const Color(0xFFF5F3FF),
          border: Border.all(color: const Color(0xFFDDD6FE)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _AvatarTile(color: post.accent, icon: Icons.payments_outlined),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Appreciation',
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: const Color(0xFF2E1065),
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Creator appreciation is available only when policy checks and connection state allow it.',
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: const Color(0xFF5B4B7A),
                    ),
                  ),
                  const SizedBox(height: 10),
                  _VariantStatusRow(post: post),
                  const SizedBox(height: 10),
                  _ChipWrap(chips: post.chips),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MediaControlBar extends StatelessWidget {
  const _MediaControlBar();

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label:
          'Media controls: muted by default, captions on, reduced-motion static preview',
      child: const Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          _MediaControlChip(
            icon: Icons.volume_off_outlined,
            label: 'Muted',
            tooltip: 'Muted by default',
          ),
          _MediaControlChip(
            icon: Icons.closed_caption_outlined,
            label: 'Captions',
            tooltip: 'Captions on',
          ),
          _MediaControlChip(
            icon: Icons.motion_photos_off_outlined,
            label: 'Static',
            tooltip: 'Reduced-motion static preview',
          ),
        ],
      ),
    );
  }
}

class _MediaControlChip extends StatelessWidget {
  const _MediaControlChip({
    required this.icon,
    required this.label,
    required this.tooltip,
  });

  final IconData icon;
  final String label;
  final String tooltip;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: OutlinedButton.icon(
        onPressed: () {
          ScaffoldMessenger.maybeOf(context)?.showSnackBar(
            SnackBar(content: Text('$tooltip is available on live Care Feed items.')),
          );
        },
        icon: Icon(icon, size: 16),
        label: Text(label),
        style: OutlinedButton.styleFrom(
          foregroundColor: const Color(0xFF31463F),
          side: const BorderSide(color: Color(0xFFE0E7E3)),
          visualDensity: VisualDensity.compact,
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        ),
      ),
    );
  }
}

class _VariantStatusRow extends StatelessWidget {
  const _VariantStatusRow({required this.post});

  final FypPreviewPost post;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label: post.variantSemanticLabel,
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          _VariantChip(
            label: post.variantLabel,
            icon: post.variantIcon,
            color: post.accent,
          ),
          if (post.accessLabel != null)
            _VariantChip(
              label: post.accessLabel!,
              icon: Icons.visibility_outlined,
              color: post.accent,
            ),
        ],
      ),
    );
  }
}

class _VariantChip extends StatelessWidget {
  const _VariantChip({
    required this.label,
    required this.icon,
    required this.color,
  });

  final String label;
  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 220),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(999),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 14, color: color),
              const SizedBox(width: 5),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: color,
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FypStatePreviewGrid extends StatelessWidget {
  const _FypStatePreviewGrid();

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label: 'Care feed state previews: loading, error, offline, unavailable',
      child: LayoutBuilder(
        builder: (context, constraints) {
          const spacing = 12.0;
          final twoColumnWidth = (constraints.maxWidth - spacing) / 2;
          final cardWidth = constraints.maxWidth >= 620
              ? twoColumnWidth
              : constraints.maxWidth;

          return Wrap(
            spacing: spacing,
            runSpacing: spacing,
            children: [
              SizedBox(width: cardWidth, child: const _FypLoadingPreviewCard()),
              SizedBox(
                width: cardWidth,
                child: const LifeNestStatePanel.error(
                  title: 'We could not load your feed.',
                  body:
                      'Saved care content remains available while you try again.',
                ),
              ),
              SizedBox(
                width: cardWidth,
                child: const LifeNestStatePanel.offline(
                  title: "You're offline.",
                  body:
                      'Saved care content remains available. Appreciation waits until you reconnect.',
                ),
              ),
              SizedBox(
                width: cardWidth,
                child: const LifeNestStatePanel.locked(
                  title: 'Guest preview unavailable',
                  body:
                      'Sign in or wait for review approval to open this reel.',
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _FypLoadingPreviewCard extends StatelessWidget {
  const _FypLoadingPreviewCard();

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label: 'Care feed loading preview',
      child: const LifeNestSurfaceCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Your care feed is getting ready.'),
            SizedBox(height: 12),
            LifeNestSkeletonBox(height: 150),
            SizedBox(height: 12),
            LifeNestSkeletonBox(width: 180, height: 18),
            SizedBox(height: 8),
            LifeNestSkeletonBox(height: 14),
            SizedBox(height: 8),
            LifeNestSkeletonBox(width: 140, height: 14),
          ],
        ),
      ),
    );
  }
}

class _FeedHeader extends StatelessWidget {
  const _FeedHeader({
    this.response,
    this.onSearchPressed,
    this.onNotificationsPressed,
  });

  final NestReelFeedResponse? response;
  final VoidCallback? onSearchPressed;
  final VoidCallback? onNotificationsPressed;

  @override
  Widget build(BuildContext context) {
    final categoryLabel = NestReelFeedContinuity.categoryLabel(
      response?.category,
    );
    final subtitle = response == null
        ? 'Static NestReel care-feed skeletons'
        : response!.isFallback
        ? 'Low-bandwidth NestReel continuity in $categoryLabel'
        : 'NestReel continuity in $categoryLabel';

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: LifeNestPageHeader(title: 'Care Feed', line: subtitle),
        ),
        IconButton(
          tooltip: 'Search',
          onPressed:
              onSearchPressed ??
              () => Navigator.of(context).pushNamed('/search'),
          icon: const Icon(Icons.search),
        ),
        IconButton(
          tooltip: 'Notifications',
          onPressed:
              onNotificationsPressed ??
              () => Navigator.of(context).pushNamed('/notifications'),
          icon: const Icon(Icons.notifications_none),
        ),
      ],
    );
  }
}

class _NestReelContinuityBanner extends StatelessWidget {
  const _NestReelContinuityBanner({
    required this.response,
    required this.loading,
    required this.offline,
    required this.activeCategory,
  });

  final NestReelFeedResponse? response;
  final bool loading;
  final bool offline;
  final String activeCategory;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isFallback = response?.isFallback ?? false;
    final isCached = response?.isCached ?? false;
    final category = NestReelFeedContinuity.categoryFor(
      response?.category ?? activeCategory,
    );
    final adjacent = NestReelFeedContinuity.adjacentCategory(
      category.id,
      NestReelCategoryDirection.next,
    );
    final maxDuration = response?.maxDurationSeconds ?? 180;
    final itemCount = response?.items.length ?? 0;
    final itemKind = isFallback
        ? 'fallback'
        : isCached
        ? 'cached'
        : 'live';

    return Semantics(
      container: true,
      label:
          'NestReel rules for ${category.label}: vertical swipe stays in ${category.label}, horizontal swipe moves to adjacent ${adjacent.label}, low-bandwidth fallback preserves category continuity, safety review can pause distribution',
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFFFDFCFA),
          border: Border.all(color: const Color(0xFFE7E5E4)),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                offline
                    ? Icons.cloud_off_outlined
                    : loading
                    ? Icons.sync_outlined
                    : Icons.account_tree_outlined,
                color: const Color(0xFF18181B),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      isFallback
                          ? 'Low-bandwidth fallback active'
                          : isCached
                          ? 'Cached NestReel continuity'
                          : offline
                          ? 'Offline fallback active'
                          : loading
                          ? 'Loading NestReel continuity'
                          : 'NestReel continuity',
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: const Color(0xFF18181B),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Vertical stays in ${category.label}. Horizontal moves to ${adjacent.label} by wellness adjacency. Videos cap at ${maxDuration}s. $itemCount $itemKind items loaded.',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF52525B),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        const _DarkTextChip(label: 'Care context reviewed'),
                        const _DarkTextChip(label: 'Safety review ready'),
                        const _DarkTextChip(label: 'Report always available'),
                        if (isFallback)
                          const _DarkTextChip(label: 'Same-category fallback'),
                        if (isCached)
                          const _DarkTextChip(label: 'Cached feed fallback'),
                        if (isFallback)
                          _DarkTextChip(label: 'Adjacent: ${adjacent.label}'),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ModeTabs extends StatelessWidget {
  const _ModeTabs({required this.theme});

  final ThemeData theme;

  @override
  Widget build(BuildContext context) {
    const tabs = ['Care Feed', 'Reels', 'Following'];

    return Row(
      children: [
        for (final tab in tabs) ...[
          Expanded(
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 10),
              decoration: BoxDecoration(
                color: tab == tabs.first
                    ? const Color(0xFF18181B)
                    : const Color(0xFFFDFCFA),
                border: Border.all(
                  color: tab == tabs.first
                      ? const Color(0xFF18181B)
                      : const Color(0xFFE7E5E4),
                ),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                tab,
                textAlign: TextAlign.center,
                style: theme.textTheme.labelLarge?.copyWith(
                  color: tab == tabs.first
                      ? const Color(0xFFF6F6F2)
                      : const Color(0xFF18181B),
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ),
          if (tab != tabs.last) const SizedBox(width: 8),
        ],
      ],
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle({required this.theme, required this.title});

  final ThemeData theme;
  final String title;

  @override
  Widget build(BuildContext context) {
    return Text(
      title,
      style: theme.textTheme.titleLarge?.copyWith(
        color: const Color(0xFF10201D),
        fontWeight: FontWeight.w800,
      ),
    );
  }
}

class _AvatarTile extends StatelessWidget {
  const _AvatarTile({required this.color, required this.icon});

  final Color color;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 48,
      height: 48,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(icon, color: Colors.white),
    );
  }
}

class _PostIdentity extends StatelessWidget {
  const _PostIdentity({required this.theme, required this.post});

  final ThemeData theme;
  final FypPreviewPost post;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          post.creator,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: theme.textTheme.titleMedium?.copyWith(
            color: const Color(0xFF10201D),
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          '${post.category} - ${post.district} - ${post.stats}',
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: theme.textTheme.bodySmall?.copyWith(
            color: const Color(0xFF5F6F69),
          ),
        ),
      ],
    );
  }
}

class _NestReelActionRail extends StatelessWidget {
  const _NestReelActionRail({
    required this.post,
    this.feedback,
    this.pendingAction,
    this.safetyBlockedActions = const <String>{},
    this.onAction,
  });

  final FypPreviewPost post;
  final _NestReelActionFeedback? feedback;
  final String? pendingAction;
  final Set<String> safetyBlockedActions;
  final Future<void> Function(_NestReelActionSpec action)? onAction;

  @override
  Widget build(BuildContext context) {
    final enabled = onAction != null && post.reelId != null;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(
          container: true,
          label: enabled
              ? 'NestReel actions for ${post.title}: save, complete, report, appreciate'
              : 'NestReel actions preview: save, complete, report, appreciate',
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final action in _NestReelActionSpec.all)
                _NestReelActionButton(
                  action: action,
                  enabled: enabled,
                  pending: pendingAction == action.apiValue,
                  safetyBlocked: safetyBlockedActions.contains(action.apiValue),
                  onPressed: enabled ? () => onAction!(action) : null,
                ),
            ],
          ),
        ),
        if (feedback != null) ...[
          const SizedBox(height: 10),
          _NestReelActionFeedbackBanner(feedback: feedback!),
        ],
      ],
    );
  }
}

class _NestReelActionButton extends StatelessWidget {
  const _NestReelActionButton({
    required this.action,
    required this.enabled,
    required this.pending,
    required this.safetyBlocked,
    required this.onPressed,
  });

  final _NestReelActionSpec action;
  final bool enabled;
  final bool pending;
  final bool safetyBlocked;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final foregroundColor = const Color(0xFF18181B);
    final disabledByState = pending || safetyBlocked;
    final icon = pending
        ? Icons.hourglass_empty
        : safetyBlocked
        ? Icons.health_and_safety_outlined
        : action.icon;
    final label = pending
        ? action.pendingLabel
        : safetyBlocked
        ? 'In review'
        : action.label;
    final tooltip = safetyBlocked
        ? 'This action is paused while care safety is reviewed.'
        : action.tooltip;

    return ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 128, minHeight: 40),
      child: Semantics(
        button: true,
        enabled: enabled && !disabledByState,
        label: safetyBlocked
            ? '${action.semanticLabel}, safety review active'
            : action.semanticLabel,
        child: Tooltip(
          message: tooltip,
          child: OutlinedButton.icon(
            onPressed: disabledByState ? null : onPressed,
            icon: Icon(icon, size: 16),
            label: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
            style: OutlinedButton.styleFrom(
              foregroundColor: foregroundColor,
              disabledForegroundColor: const Color(0xFFA1A1AA),
              side: BorderSide(
                color: action.destructive
                    ? const Color(0xFF18181B)
                    : const Color(0xFFE7E5E4),
              ),
              visualDensity: VisualDensity.compact,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _NestReelActionFeedbackBanner extends StatelessWidget {
  const _NestReelActionFeedbackBanner({required this.feedback});

  final _NestReelActionFeedback feedback;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      container: true,
      liveRegion: true,
      label: feedback.semanticLabel,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: feedback.accepted
              ? const Color(0xFFEFF6F3)
              : const Color(0xFFFFFBEB),
          border: Border.all(
            color: feedback.accepted
                ? const Color(0xFFCFE7DD)
                : const Color(0xFFFDE68A),
          ),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                feedback.accepted
                    ? Icons.check_circle_outline
                    : Icons.block_outlined,
                color: feedback.accepted
                    ? const Color(0xFF0F766E)
                    : const Color(0xFF92400E),
                size: 18,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  feedback.message,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF31463F),
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _NestReelActionSpec {
  const _NestReelActionSpec({
    required this.apiValue,
    required this.label,
    required this.pendingLabel,
    required this.semanticLabel,
    required this.tooltip,
    required this.icon,
    this.amount,
    this.destructive = false,
  });

  final String apiValue;
  final String label;
  final String pendingLabel;
  final String semanticLabel;
  final String tooltip;
  final IconData icon;
  final num? amount;
  final bool destructive;

  static const save = _NestReelActionSpec(
    apiValue: 'save',
    label: 'Save',
    pendingLabel: 'Saving',
    semanticLabel: 'Save NestReel',
    tooltip: 'Save this NestReel',
    icon: Icons.bookmark_border,
  );

  static const completion = _NestReelActionSpec(
    apiValue: 'completion',
    label: 'Complete',
    pendingLabel: 'Saving',
    semanticLabel: 'Mark NestReel complete',
    tooltip: 'Mark complete',
    icon: Icons.task_alt_outlined,
  );

  static const report = _NestReelActionSpec(
    apiValue: 'report',
    label: 'Report',
    pendingLabel: 'Sending',
    semanticLabel: 'Report NestReel',
    tooltip: 'Report this NestReel',
    icon: Icons.flag_outlined,
    destructive: true,
  );

  static const tip = _NestReelActionSpec(
    apiValue: 'tip',
    label: 'Appreciate',
    pendingLabel: 'Sending',
    semanticLabel: 'Appreciate creator',
    tooltip: 'Show appreciation',
    icon: Icons.volunteer_activism_outlined,
    amount: 500,
  );

  static const all = <_NestReelActionSpec>[save, completion, report, tip];
}

class _NestReelActionFeedback {
  const _NestReelActionFeedback({
    required this.accepted,
    required this.message,
    required this.semanticLabel,
  });

  final bool accepted;
  final String message;
  final String semanticLabel;

  factory _NestReelActionFeedback.fromResult(
    _NestReelActionSpec action,
    NestReelActionResult result,
  ) {
    if (result.accepted) {
      if (action.apiValue == 'report') {
        return _NestReelActionFeedback(
          accepted: true,
          message: 'Report received. This does not change the care feed.',
          semanticLabel: 'NestReel ${action.label} received feedback',
        );
      }

      if (!result.moderation.amplificationAllowed) {
        return _NestReelActionFeedback(
          accepted: true,
          message: '${action._feedbackNoun} saved. Care review remains active.',
          semanticLabel: 'NestReel ${action.label} recorded feedback',
        );
      }

      return _NestReelActionFeedback(
        accepted: true,
        message: action._acceptedMessage,
        semanticLabel: 'NestReel ${action.label} accepted feedback',
      );
    }

    return _NestReelActionFeedback(
      accepted: false,
      message: '${action._feedbackNoun} paused. This content is under review.',
      semanticLabel: 'NestReel ${action.label} blocked feedback',
    );
  }

  factory _NestReelActionFeedback.unavailable(_NestReelActionSpec action) {
    return _NestReelActionFeedback(
      accepted: false,
      message: action._unavailableMessage,
      semanticLabel: 'NestReel ${action.label} unavailable feedback',
    );
  }
}

extension on _NestReelActionSpec {
  String get _feedbackNoun {
    return switch (apiValue) {
      'completion' => 'Completion',
      'tip' => 'Appreciation',
      _ => label,
    };
  }

  String get _acceptedMessage {
    return switch (apiValue) {
      'save' => 'Saved for later.',
      'completion' => 'Marked complete.',
      'tip' => 'Appreciation sent.',
      _ => '$label saved.',
    };
  }

  String get _unavailableMessage {
    return switch (apiValue) {
      'report' => 'Report could not be sent. Check connection and try again.',
      'tip' => 'Appreciation is unavailable. Reconnect before trying again.',
      _ => 'Action could not be saved. Check connection and try again.',
    };
  }
}

class _ChipWrap extends StatelessWidget {
  const _ChipWrap({required this.chips});

  final List<String> chips;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [for (final chip in chips) _DarkTextChip(label: chip)],
    );
  }
}

class _DarkTextChip extends StatelessWidget {
  const _DarkTextChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0xFFF6F6F2),
        border: Border.all(color: const Color(0xFFE7E5E4)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: const Color(0xFF18181B),
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    );
  }
}

class _LightChip extends StatelessWidget {
  const _LightChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0x33FFFFFF),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: Colors.white,
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
    );
  }
}

class FypPreviewPost {
  const FypPreviewPost({
    required this.creator,
    required this.district,
    required this.title,
    required this.body,
    required this.category,
    required this.variantLabel,
    required this.variantIcon,
    required this.accent,
    required this.icon,
    required this.stats,
    required this.chips,
    this.accessLabel,
    this.aiConfidence,
    this.professionalEscalationAvailable = true,
    this.aiSafetySignals = const <String>[],
    this.reelId,
  });

  final String creator;
  final String district;
  final String title;
  final String body;
  final String category;
  final String variantLabel;
  final IconData variantIcon;
  final String? accessLabel;
  final Color accent;
  final IconData icon;
  final String stats;
  final List<String> chips;
  final double? aiConfidence;
  final bool professionalEscalationAvailable;
  final List<String> aiSafetySignals;
  final String? reelId;

  String get variantSemanticLabel {
    return [variantLabel, if (accessLabel != null) accessLabel!].join(', ');
  }

  String get semanticLabel {
    return [
      title,
      creator,
      variantLabel,
      if (accessLabel != null) accessLabel!,
      'muted by default',
      'captions on',
      'reduced-motion static preview',
    ].join(', ');
  }
}

class ReelPreview {
  const ReelPreview({
    required this.title,
    required this.creator,
    required this.label,
    required this.variantLabel,
    required this.color,
    required this.icon,
    this.semanticVariantLabel,
    this.locked = false,
  });

  final String title;
  final String creator;
  final String label;
  final String variantLabel;
  final String? semanticVariantLabel;
  final Color color;
  final IconData icon;
  final bool locked;

  String get semanticLabel {
    return [
      title,
      creator,
      semanticVariantLabel ?? variantLabel,
      locked ? 'locked guest preview' : 'muted preview',
      'captions on',
      'reduced-motion static preview',
    ].join(', ');
  }
}

/// Thin following route over [FypReelsShell]. Ranked For You stays off.
class FollowingFeedScreen extends StatelessWidget {
  const FollowingFeedScreen({super.key, this.repository});

  final NestReelRepository? repository;

  @override
  Widget build(BuildContext context) {
    return FypReelsShell(repository: repository, followingMode: true);
  }
}
