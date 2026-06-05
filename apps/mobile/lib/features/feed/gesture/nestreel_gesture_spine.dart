import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';

enum NestReelVerticalDirection { previous, next }

enum NestReelHorizontalDirection { previous, next }

@immutable
class NestReelCategoryNode {
  const NestReelCategoryNode({
    required this.id,
    required this.label,
    this.previousCategoryId,
    this.nextCategoryId,
  });

  final String id;
  final String label;
  final String? previousCategoryId;
  final String? nextCategoryId;
}

@immutable
class NestReelSpineSnapshot {
  const NestReelSpineSnapshot({
    required this.activeCategory,
    required this.activeCategoryIndex,
    required this.activeItemIndex,
    required this.activeItemCount,
    required this.canMoveToPreviousItem,
    required this.canMoveToNextItem,
    required this.canMoveToPreviousCategory,
    required this.canMoveToNextCategory,
    required this.reducedMotion,
  });

  final NestReelCategoryNode activeCategory;
  final int activeCategoryIndex;
  final int activeItemIndex;
  final int activeItemCount;
  final bool canMoveToPreviousItem;
  final bool canMoveToNextItem;
  final bool canMoveToPreviousCategory;
  final bool canMoveToNextCategory;
  final bool reducedMotion;

  String get activeCategoryId => activeCategory.id;
  String get activeCategoryLabel => activeCategory.label;

  String get positionLabel {
    return '$activeCategoryLabel reel ${activeItemIndex + 1} of $activeItemCount';
  }

  String get fallbackLabel {
    if (reducedMotion) {
      return 'Reduced motion static fallback active; no video playback';
    }

    return 'Static preview; no video playback';
  }

  String get semanticLabel {
    return [
      'NestReel gesture spine',
      positionLabel,
      'vertical swipe stays in $activeCategoryLabel',
      'horizontal swipe moves to adjacent categories',
      fallbackLabel,
    ].join(', ');
  }

  NestReelSpineSnapshot copyWith({bool? reducedMotion}) {
    return NestReelSpineSnapshot(
      activeCategory: activeCategory,
      activeCategoryIndex: activeCategoryIndex,
      activeItemIndex: activeItemIndex,
      activeItemCount: activeItemCount,
      canMoveToPreviousItem: canMoveToPreviousItem,
      canMoveToNextItem: canMoveToNextItem,
      canMoveToPreviousCategory: canMoveToPreviousCategory,
      canMoveToNextCategory: canMoveToNextCategory,
      reducedMotion: reducedMotion ?? this.reducedMotion,
    );
  }
}

class NestReelSpineController extends ChangeNotifier {
  NestReelSpineController({
    required List<NestReelCategoryNode> categories,
    required Map<String, int> itemCounts,
    String? initialCategoryId,
    int initialItemIndex = 0,
  }) : _categories = _sanitizeCategories(categories) {
    _itemCounts = _sanitizeItemCounts(_categories, itemCounts);
    _activeCategoryId = _resolveCategoryId(initialCategoryId);
    _activeItemIndex = _clampItemIndex(_activeCategoryId, initialItemIndex);
  }

  static const NestReelCategoryNode _fallbackCategory = NestReelCategoryNode(
    id: 'vively',
    label: 'Wellness',
  );

  List<NestReelCategoryNode> _categories;
  late Map<String, int> _itemCounts;
  String _activeCategoryId = '';
  int _activeItemIndex = 0;

  List<NestReelCategoryNode> get categories => _categories;

  NestReelSpineSnapshot snapshot({bool reducedMotion = false}) {
    final activeCategory = _categoryForId(_activeCategoryId);
    final activeCategoryIndex = _categories.indexWhere(
      (category) => category.id == activeCategory.id,
    );
    final activeItemCount = _itemCountFor(activeCategory.id);

    return NestReelSpineSnapshot(
      activeCategory: activeCategory,
      activeCategoryIndex: activeCategoryIndex < 0 ? 0 : activeCategoryIndex,
      activeItemIndex: _activeItemIndex,
      activeItemCount: activeItemCount,
      canMoveToPreviousItem: _activeItemIndex > 0,
      canMoveToNextItem: _activeItemIndex < activeItemCount - 1,
      canMoveToPreviousCategory:
          _adjacentCategoryId(
            activeCategory,
            NestReelHorizontalDirection.previous,
          ) !=
          null,
      canMoveToNextCategory:
          _adjacentCategoryId(
            activeCategory,
            NestReelHorizontalDirection.next,
          ) !=
          null,
      reducedMotion: reducedMotion,
    );
  }

  bool moveVertical(NestReelVerticalDirection direction) {
    final itemCount = _itemCountFor(_activeCategoryId);
    final delta = direction == NestReelVerticalDirection.next ? 1 : -1;
    final nextIndex = (_activeItemIndex + delta)
        .clamp(0, itemCount - 1)
        .toInt();

    if (nextIndex == _activeItemIndex) {
      return false;
    }

    _activeItemIndex = nextIndex;
    notifyListeners();
    return true;
  }

  bool moveHorizontal(NestReelHorizontalDirection direction) {
    final activeCategory = _categoryForId(_activeCategoryId);
    final nextCategoryId = _adjacentCategoryId(activeCategory, direction);

    if (nextCategoryId == null) {
      return false;
    }

    _activeCategoryId = nextCategoryId;
    _activeItemIndex = _clampItemIndex(_activeCategoryId, _activeItemIndex);
    notifyListeners();
    return true;
  }

  void updateGraph({
    required List<NestReelCategoryNode> categories,
    required Map<String, int> itemCounts,
    String? preferredCategoryId,
  }) {
    _categories = _sanitizeCategories(categories);
    _itemCounts = _sanitizeItemCounts(_categories, itemCounts);
    _activeCategoryId = _resolveCategoryId(
      preferredCategoryId ?? _activeCategoryId,
    );
    _activeItemIndex = _clampItemIndex(_activeCategoryId, _activeItemIndex);
    notifyListeners();
  }

  static List<NestReelCategoryNode> _sanitizeCategories(
    List<NestReelCategoryNode> categories,
  ) {
    final seenIds = <String>{};
    final sanitized = <NestReelCategoryNode>[];

    for (final category in categories) {
      final id = category.id.trim();
      if (id.isEmpty || !seenIds.add(id)) {
        continue;
      }
      sanitized.add(category);
    }

    if (sanitized.isEmpty) {
      return const [_fallbackCategory];
    }

    return List<NestReelCategoryNode>.unmodifiable(sanitized);
  }

  static Map<String, int> _sanitizeItemCounts(
    List<NestReelCategoryNode> categories,
    Map<String, int> itemCounts,
  ) {
    return Map<String, int>.unmodifiable({
      for (final category in categories)
        category.id: math.max(1, itemCounts[category.id] ?? 1),
    });
  }

  String _resolveCategoryId(String? categoryId) {
    if (categoryId != null &&
        _categories.any((item) => item.id == categoryId)) {
      return categoryId;
    }

    if (_categories.any((item) => item.id == _activeCategoryId)) {
      return _activeCategoryId;
    }

    return _categories.first.id;
  }

  NestReelCategoryNode _categoryForId(String categoryId) {
    return _categories.firstWhere(
      (category) => category.id == categoryId,
      orElse: () => _categories.first,
    );
  }

  int _itemCountFor(String categoryId) {
    return _itemCounts[categoryId] ?? 1;
  }

  int _clampItemIndex(String categoryId, int itemIndex) {
    return itemIndex.clamp(0, _itemCountFor(categoryId) - 1).toInt();
  }

  String? _adjacentCategoryId(
    NestReelCategoryNode category,
    NestReelHorizontalDirection direction,
  ) {
    final explicitCategoryId = switch (direction) {
      NestReelHorizontalDirection.previous => category.previousCategoryId,
      NestReelHorizontalDirection.next => category.nextCategoryId,
    };

    if (_containsCategory(explicitCategoryId)) {
      return explicitCategoryId;
    }

    final activeIndex = _categories.indexWhere(
      (item) => item.id == category.id,
    );
    if (activeIndex < 0) {
      return null;
    }

    final targetIndex = direction == NestReelHorizontalDirection.next
        ? activeIndex + 1
        : activeIndex - 1;
    if (targetIndex < 0 || targetIndex >= _categories.length) {
      return null;
    }

    return _categories[targetIndex].id;
  }

  bool _containsCategory(String? categoryId) {
    return categoryId != null &&
        _categories.any((category) => category.id == categoryId);
  }
}

typedef NestReelSpineWidgetBuilder =
    Widget Function(BuildContext context, NestReelSpineSnapshot snapshot);

class NestReelGestureSpine extends StatefulWidget {
  const NestReelGestureSpine({
    required this.categories,
    required this.itemCounts,
    required this.builder,
    this.initialCategoryId,
    this.initialItemIndex = 0,
    this.forceStaticFallback = false,
    this.dragThreshold = 44,
    this.onChanged,
    super.key,
  });

  final List<NestReelCategoryNode> categories;
  final Map<String, int> itemCounts;
  final NestReelSpineWidgetBuilder builder;
  final String? initialCategoryId;
  final int initialItemIndex;
  final bool forceStaticFallback;
  final double dragThreshold;
  final ValueChanged<NestReelSpineSnapshot>? onChanged;

  @override
  State<NestReelGestureSpine> createState() => _NestReelGestureSpineState();
}

class _NestReelGestureSpineState extends State<NestReelGestureSpine> {
  late final NestReelSpineController _controller = NestReelSpineController(
    categories: widget.categories,
    itemCounts: widget.itemCounts,
    initialCategoryId: widget.initialCategoryId,
    initialItemIndex: widget.initialItemIndex,
  );

  @override
  void didUpdateWidget(NestReelGestureSpine oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (!listEquals(oldWidget.categories, widget.categories) ||
        !mapEquals(oldWidget.itemCounts, widget.itemCounts) ||
        oldWidget.initialCategoryId != widget.initialCategoryId) {
      _controller.updateGraph(
        categories: widget.categories,
        itemCounts: widget.itemCounts,
        preferredCategoryId: widget.initialCategoryId,
      );
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reducedMotion =
        widget.forceStaticFallback || _mediaReducedMotion(context);

    return AnimatedBuilder(
      animation: _controller,
      builder: (context, child) {
        final snapshot = _controller.snapshot(reducedMotion: reducedMotion);

        return NestReelGestureRegion(
          controller: _controller,
          dragThreshold: widget.dragThreshold,
          forceStaticFallback: widget.forceStaticFallback,
          onChanged: widget.onChanged,
          child: widget.builder(context, snapshot),
        );
      },
    );
  }
}

class NestReelGestureRegion extends StatefulWidget {
  const NestReelGestureRegion({
    required this.controller,
    required this.child,
    this.dragThreshold = 44,
    this.forceStaticFallback = false,
    this.onChanged,
    this.semanticLabel,
    super.key,
  });

  final NestReelSpineController controller;
  final Widget child;
  final double dragThreshold;
  final bool forceStaticFallback;
  final ValueChanged<NestReelSpineSnapshot>? onChanged;
  final String? semanticLabel;

  @override
  State<NestReelGestureRegion> createState() => _NestReelGestureRegionState();
}

class _NestReelGestureRegionState extends State<NestReelGestureRegion> {
  static const double _minimumFlingVelocity = 260;

  Offset _dragOffset = Offset.zero;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_handleControllerChanged);
  }

  @override
  void didUpdateWidget(NestReelGestureRegion oldWidget) {
    super.didUpdateWidget(oldWidget);

    if (oldWidget.controller != widget.controller) {
      oldWidget.controller.removeListener(_handleControllerChanged);
      widget.controller.addListener(_handleControllerChanged);
    }
  }

  @override
  void dispose() {
    widget.controller.removeListener(_handleControllerChanged);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reducedMotion =
        widget.forceStaticFallback || _mediaReducedMotion(context);
    final snapshot = widget.controller.snapshot(reducedMotion: reducedMotion);

    return Semantics(
      container: true,
      liveRegion: true,
      label: widget.semanticLabel ?? snapshot.semanticLabel,
      customSemanticsActions: _semanticsActions(snapshot, reducedMotion),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onPanStart: (_) {
          _dragOffset = Offset.zero;
        },
        onPanUpdate: (details) {
          _dragOffset += details.delta;
        },
        onPanEnd: (details) {
          _handlePanEnd(details.velocity.pixelsPerSecond, reducedMotion);
        },
        child: widget.child,
      ),
    );
  }

  Map<CustomSemanticsAction, VoidCallback> _semanticsActions(
    NestReelSpineSnapshot snapshot,
    bool reducedMotion,
  ) {
    final actions = <CustomSemanticsAction, VoidCallback>{};

    if (snapshot.canMoveToNextItem) {
      actions[CustomSemanticsAction(
        label: 'Next reel in ${snapshot.activeCategoryLabel}',
      )] = () {
        _moveVertical(NestReelVerticalDirection.next, reducedMotion);
      };
    }

    if (snapshot.canMoveToPreviousItem) {
      actions[CustomSemanticsAction(
        label: 'Previous reel in ${snapshot.activeCategoryLabel}',
      )] = () {
        _moveVertical(NestReelVerticalDirection.previous, reducedMotion);
      };
    }

    if (snapshot.canMoveToNextCategory) {
      actions[const CustomSemanticsAction(
        label: 'Next adjacent category',
      )] = () {
        _moveHorizontal(NestReelHorizontalDirection.next, reducedMotion);
      };
    }

    if (snapshot.canMoveToPreviousCategory) {
      actions[const CustomSemanticsAction(
        label: 'Previous adjacent category',
      )] = () {
        _moveHorizontal(NestReelHorizontalDirection.previous, reducedMotion);
      };
    }

    return actions;
  }

  void _handlePanEnd(Offset velocity, bool reducedMotion) {
    final horizontal = _intentValue(velocity.dx, _dragOffset.dx);
    final vertical = _intentValue(velocity.dy, _dragOffset.dy);

    _dragOffset = Offset.zero;

    if (horizontal.abs() < widget.dragThreshold &&
        vertical.abs() < widget.dragThreshold) {
      return;
    }

    if (horizontal.abs() > vertical.abs()) {
      _moveHorizontal(
        horizontal < 0
            ? NestReelHorizontalDirection.next
            : NestReelHorizontalDirection.previous,
        reducedMotion,
      );
      return;
    }

    _moveVertical(
      vertical < 0
          ? NestReelVerticalDirection.next
          : NestReelVerticalDirection.previous,
      reducedMotion,
    );
  }

  double _intentValue(double velocity, double dragDistance) {
    if (velocity.abs() >= _minimumFlingVelocity) {
      return velocity.sign * math.max(widget.dragThreshold, velocity.abs());
    }

    return dragDistance;
  }

  void _moveVertical(NestReelVerticalDirection direction, bool reducedMotion) {
    if (widget.controller.moveVertical(direction)) {
      _notifyChanged(reducedMotion);
    }
  }

  void _moveHorizontal(
    NestReelHorizontalDirection direction,
    bool reducedMotion,
  ) {
    if (widget.controller.moveHorizontal(direction)) {
      _notifyChanged(reducedMotion);
    }
  }

  void _notifyChanged(bool reducedMotion) {
    widget.onChanged?.call(
      widget.controller.snapshot(reducedMotion: reducedMotion),
    );
  }

  void _handleControllerChanged() {
    if (mounted) {
      setState(() {});
    }
  }
}

class NestReelGestureStatusPanel extends StatelessWidget {
  const NestReelGestureStatusPanel({
    required this.snapshot,
    this.accent = const Color(0xFF0F766E),
    super.key,
  });

  final NestReelSpineSnapshot snapshot;
  final Color accent;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE0E7E3)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final compact = constraints.maxWidth < 520;
            final header = _SpineStatusHeader(
              accent: accent,
              titleStyle: theme.textTheme.titleSmall,
              bodyStyle: theme.textTheme.bodySmall,
              positionLabel: snapshot.positionLabel,
            );
            final chips = _SpineStatusChips(snapshot: snapshot);

            if (compact) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  header,
                  const SizedBox(height: 10),
                  _SpineStatusIconChips(snapshot: snapshot),
                ],
              );
            }

            return Row(
              children: [
                Expanded(child: header),
                const SizedBox(width: 10),
                chips,
              ],
            );
          },
        ),
      ),
    );
  }
}

class _SpineStatusHeader extends StatelessWidget {
  const _SpineStatusHeader({
    required this.accent,
    required this.titleStyle,
    required this.bodyStyle,
    required this.positionLabel,
  });

  final Color accent;
  final TextStyle? titleStyle;
  final TextStyle? bodyStyle;
  final String positionLabel;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 42,
          height: 42,
          decoration: BoxDecoration(
            color: accent,
            borderRadius: BorderRadius.circular(8),
          ),
          child: const Icon(Icons.account_tree_outlined, color: Colors.white),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'NestReel spine',
                style: titleStyle?.copyWith(
                  color: const Color(0xFF10201D),
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                positionLabel,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: bodyStyle?.copyWith(color: const Color(0xFF4B5F58)),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _SpineStatusChips extends StatelessWidget {
  const _SpineStatusChips({required this.snapshot});

  final NestReelSpineSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      alignment: WrapAlignment.end,
      children: [
        _SpineStatusChip(
          icon: Icons.swap_vert_rounded,
          label: 'Same category',
          enabled: snapshot.canMoveToPreviousItem || snapshot.canMoveToNextItem,
        ),
        _SpineStatusChip(
          icon: Icons.swap_horiz_rounded,
          label: 'Adjacent',
          enabled:
              snapshot.canMoveToPreviousCategory ||
              snapshot.canMoveToNextCategory,
        ),
        _SpineStatusChip(
          icon: Icons.motion_photos_off_outlined,
          label: snapshot.reducedMotion ? 'Reduced motion' : 'Static',
          enabled: true,
        ),
      ],
    );
  }
}

class _SpineStatusIconChips extends StatelessWidget {
  const _SpineStatusIconChips({required this.snapshot});

  final NestReelSpineSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: [
        _SpineStatusIconChip(
          icon: Icons.swap_vert_rounded,
          label: 'Same category continuity',
          enabled: snapshot.canMoveToPreviousItem || snapshot.canMoveToNextItem,
        ),
        _SpineStatusIconChip(
          icon: Icons.swap_horiz_rounded,
          label: 'Adjacent category traversal',
          enabled:
              snapshot.canMoveToPreviousCategory ||
              snapshot.canMoveToNextCategory,
        ),
        _SpineStatusIconChip(
          icon: Icons.motion_photos_off_outlined,
          label: snapshot.reducedMotion
              ? 'Reduced motion static fallback'
              : 'Static fallback',
          enabled: true,
        ),
      ],
    );
  }
}

class _SpineStatusIconChip extends StatelessWidget {
  const _SpineStatusIconChip({
    required this.icon,
    required this.label,
    required this.enabled,
  });

  final IconData icon;
  final String label;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final color = enabled ? const Color(0xFF31463F) : const Color(0xFF8A9A94);

    return Tooltip(
      message: label,
      child: Semantics(
        label: label,
        enabled: enabled,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: enabled ? const Color(0xFFF1F5F2) : const Color(0xFFF8FAF7),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Padding(
            padding: const EdgeInsets.all(7),
            child: Icon(icon, size: 16, color: color),
          ),
        ),
      ),
    );
  }
}

class _SpineStatusChip extends StatelessWidget {
  const _SpineStatusChip({
    required this.icon,
    required this.label,
    required this.enabled,
  });

  final IconData icon;
  final String label;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final color = enabled ? const Color(0xFF31463F) : const Color(0xFF8A9A94);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: enabled ? const Color(0xFFF1F5F2) : const Color(0xFFF8FAF7),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: color),
            const SizedBox(width: 5),
            Text(
              label,
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: color,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

bool _mediaReducedMotion(BuildContext context) {
  return MediaQuery.maybeOf(context)?.disableAnimations ?? false;
}
