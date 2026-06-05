import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/feed/data/nestreel_repository.dart';
import 'package:lifenest_mobile/features/feed/gesture/nestreel_gesture_spine.dart';
import 'package:lifenest_mobile/features/feed/ui/fyp_reels_shell.dart';

void main() {
  Finder mainScroll() {
    return find
        .byWidgetPredicate(
          (widget) =>
              widget is Scrollable &&
              (widget.axisDirection == AxisDirection.down ||
                  widget.axisDirection == AxisDirection.up),
        )
        .first;
  }

  Finder semanticsLabel(String label) {
    return find.byWidgetPredicate(
      (widget) => widget is Semantics && widget.properties.label == label,
    );
  }

  Finder semanticsLabelContaining(String labelPart) {
    return find.byWidgetPredicate(
      (widget) =>
          widget is Semantics &&
          (widget.properties.label ?? '').contains(labelPart),
    );
  }

  Finder actionButton(String label) {
    return find.widgetWithText(OutlinedButton, label);
  }

  test('NestReel low-bandwidth fallback keeps category continuity', () {
    final response = NestReelFeedResponse.lowBandwidthFallback(
      category: 'medsphere',
      reason: 'offline',
    );
    final continuity = NestReelFeedContinuity.categoryFor('medsphere');

    expect(response.isFallback, isTrue);
    expect(response.fallbackReason, 'offline');
    expect(response.category, 'medsphere');
    expect(continuity.previousCategoryId, 'nextgen');
    expect(continuity.nextCategoryId, 'herbalnest');
    expect(response.items, hasLength(2));
    expect(
      response.items.map((item) => item.category),
      everyElement('medsphere'),
    );
    expect(
      response.items.map((item) => item.adjacentCategory),
      everyElement('herbalnest'),
    );
  });

  test('NestReel repository wraps empty feeds with local fallback', () async {
    final response = await _EmptyNestReelRepository().fetchFeedWithFallback(
      category: 'fitcircle',
    );

    expect(response.isFallback, isTrue);
    expect(response.fallbackReason, 'empty_feed');
    expect(response.category, 'fitcircle');
    expect(
      response.items.map((item) => item.category),
      everyElement('fitcircle'),
    );
    expect(
      response.items.map((item) => item.adjacentCategory),
      everyElement('vively'),
    );
  });

  test(
    'NestReel repository reuses cached live feed before static fallback',
    () async {
      final repository = _FlakyNestReelRepository();

      final live = await repository.fetchFeedWithFallback(
        category: 'medsphere',
      );
      final cached = await repository.fetchFeedWithFallback(
        category: 'medsphere',
      );

      expect(live.reliability, NestReelFeedReliability.live);
      expect(cached.isCached, isTrue);
      expect(cached.usesOfflineResilience, isTrue);
      expect(cached.fallbackReason, 'repository_unavailable');
      expect(cached.category, 'medsphere');
      expect(cached.items.single.id, 'reel-test-001');
      expect(cached.items.single.category, 'medsphere');
    },
  );

  test('NestReel cache evicts oldest category when bounded', () async {
    final cache = NestReelFeedCache(capacity: 1);
    final first = _feedResponse(category: 'vively');
    final second = _feedResponse(category: 'medsphere');

    cache.write(category: 'vively', cursor: null, limit: 5, response: first);
    cache.write(
      category: 'medsphere',
      cursor: null,
      limit: 5,
      response: second,
    );

    expect(cache.read(category: 'vively', cursor: null, limit: 5), isNull);
    expect(
      cache
          .read(category: 'medsphere', cursor: null, limit: 5)
          ?.items
          .single
          .id,
      'reel-test-001',
    );
  });

  testWidgets('NestReel care feed exposes accessible media controls and variants', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: FypReelsShell()));

    expect(
      semanticsLabel(
        'Daily hydration check-in, Adaeze Wellness, Wellness preview, muted by default, captions on, reduced-motion static preview',
      ),
      findsOneWidget,
    );
    expect(
      semanticsLabel(
        'Media controls: muted by default, captions on, reduced-motion static preview',
      ),
      findsOneWidget,
    );
    expect(find.byTooltip('Muted by default'), findsOneWidget);
    expect(find.byTooltip('Captions on'), findsOneWidget);
    expect(find.byTooltip('Reduced-motion static preview'), findsOneWidget);
  });

  testWidgets(
    'NestReel keeps loading, error, offline, and unavailable previews calm',
    (tester) async {
      await tester.pumpWidget(const MaterialApp(home: FypReelsShell()));

      await tester.drag(mainScroll(), const Offset(0, -1600));
      await tester.pump(const Duration(milliseconds: 300));

      expect(
        semanticsLabel(
          'Care feed state previews: loading, error, offline, unavailable',
        ),
        findsOneWidget,
      );
      expect(semanticsLabel('Care feed loading preview'), findsOneWidget);
      expect(find.text('Your care feed is getting ready.'), findsOneWidget);
      expect(find.text('We could not load your feed.'), findsOneWidget);
      expect(find.text("You're offline."), findsOneWidget);
      expect(find.text('Guest preview unavailable'), findsOneWidget);
    },
  );

  testWidgets(
    'NestReel reels keep muted captions and static affordances labeled',
    (tester) async {
      await tester.pumpWidget(const MaterialApp(home: FypReelsShell()));

      await tester.drag(mainScroll(), const Offset(0, -520));
      await tester.pump(const Duration(milliseconds: 300));

      expect(
        semanticsLabel(
          '30 sec reset, Wellness Studio, Static preview, muted preview, captions on, reduced-motion static preview',
        ),
        findsOneWidget,
      );
      expect(find.byTooltip('Play muted preview'), findsWidgets);
    },
  );

  testWidgets('NestReel exposes bounded gesture spine preview', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: FypReelsShell()));

    expect(find.text('NestReel spine'), findsOneWidget);
    expect(find.text('Wellness reel 1 of 3'), findsOneWidget);
    expect(
      semanticsLabelContaining(
        'vertical swipe stays in Wellness, horizontal swipe moves to adjacent categories',
      ),
      findsOneWidget,
    );

    expect(find.byType(NestReelGestureRegion), findsOneWidget);
  });

  testWidgets('NestReel can hydrate from repository data', (tester) async {
    await tester.pumpWidget(
      MaterialApp(home: FypReelsShell(repository: _FakeNestReelRepository())),
    );
    await tester.pump();

    expect(find.text('NestReel continuity'), findsOneWidget);
    expect(find.text('Clinic questions before a checkup'), findsWidgets);
    expect(find.text('Care context reviewed'), findsWidgets);
    expect(find.text('Safety review ready'), findsOneWidget);
    expect(find.text('Report always available'), findsOneWidget);
    expect(find.text('Hold for care context'), findsOneWidget);
    expect(
      find.text(
        'Educational context only. This panel does not diagnose or prescribe.',
      ),
      findsOneWidget,
    );
    expect(find.text('Safety reviewed'), findsWidgets);
    expect(find.text('Professional review available'), findsWidgets);
  });

  testWidgets('NestReel keeps category continuity visible when repository fails', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: FypReelsShell(
          repository: _FailingNestReelRepository(),
          activeCategory: 'medsphere',
        ),
      ),
    );
    await tester.pump();
    await tester.pump();

    expect(find.text('Low-bandwidth fallback active'), findsOneWidget);
    expect(find.text('MedSphere continuity check-in'), findsWidgets);
    expect(
      find.text(
        'Vertical stays in MedSphere. Horizontal moves to HerbalNest by wellness adjacency. Videos cap at 180s. 2 fallback items loaded.',
      ),
      findsOneWidget,
    );
    expect(find.text('Same-category fallback'), findsOneWidget);
    expect(find.text('Adjacent: HerbalNest'), findsOneWidget);
    expect(
      semanticsLabelContaining(
        'vertical swipe stays in MedSphere, horizontal swipe moves to adjacent HerbalNest',
      ),
      findsOneWidget,
    );

    final saveButton = tester.widget<OutlinedButton>(actionButton('Save'));
    expect(saveButton.onPressed, isNull);
  });

  testWidgets('NestReel records accepted action rail taps', (tester) async {
    final repository = _FakeNestReelRepository();

    await tester.pumpWidget(
      MaterialApp(home: FypReelsShell(repository: repository)),
    );
    await tester.pump();

    expect(find.byTooltip('Save this NestReel'), findsOneWidget);
    expect(find.byTooltip('Mark complete'), findsOneWidget);
    expect(find.byTooltip('Report this NestReel'), findsOneWidget);
    expect(find.byTooltip('Show appreciation'), findsOneWidget);
    expect(find.byTooltip('Like this NestReel'), findsNothing);

    await tester.drag(mainScroll(), const Offset(0, -1200));
    await tester.pump();
    await tester.ensureVisible(actionButton('Save'));
    await tester.pump();
    await tester.tap(actionButton('Save'));
    await tester.pump();
    await tester.pump();

    expect(repository.recordedActions, hasLength(1));
    expect(repository.recordedActions.single.reelId, 'reel-test-001');
    expect(repository.recordedActions.single.action, 'save');
    expect(find.text('Saved for later.'), findsOneWidget);
    expect(
      semanticsLabelContaining('NestReel Save accepted feedback'),
      findsOneWidget,
    );
  });

  testWidgets('NestReel suppresses double taps while an action is pending', (
    tester,
  ) async {
    final completer = Completer<NestReelActionResult>();
    final repository = _PendingNestReelRepository(completer);

    await tester.pumpWidget(
      MaterialApp(home: FypReelsShell(repository: repository)),
    );
    await tester.pump();

    await tester.drag(mainScroll(), const Offset(0, -1200));
    await tester.pump();
    await tester.ensureVisible(actionButton('Save'));
    await tester.pump();

    await tester.tap(actionButton('Save'));
    await tester.pump();
    await tester.tap(actionButton('Saving'));
    await tester.pump();

    expect(repository.recordedActions, hasLength(1));
    expect(repository.recordedActions.single.action, 'save');

    completer.complete(_actionResult(action: 'save', accepted: true));
    await tester.pump();
    await tester.pump();
  });

  testWidgets('NestReel reuses the same idempotency key for a calm retry', (
    tester,
  ) async {
    var generated = 0;
    final repository = _RetryingNestReelRepository();

    await tester.pumpWidget(
      MaterialApp(
        home: FypReelsShell(
          repository: repository,
          actionIdempotencyKeyGenerator: ({required reelId, required action}) =>
              'attempt-${++generated}-$reelId-$action',
        ),
      ),
    );
    await tester.pump();

    await tester.drag(mainScroll(), const Offset(0, -1200));
    await tester.pump();
    await tester.ensureVisible(actionButton('Save'));
    await tester.pump();

    await tester.tap(actionButton('Save'));
    await tester.pump();
    await tester.pump();
    expect(
      find.text('Action could not be saved. Check connection and try again.'),
      findsOneWidget,
    );

    await tester.tap(actionButton('Save'));
    await tester.pump();
    await tester.pump();

    expect(repository.recordedActions, hasLength(2));
    expect(
      repository.recordedActions[0].idempotencyKey,
      repository.recordedActions[1].idempotencyKey,
    );
    expect(
      repository.recordedActions[0].idempotencyKey,
      'attempt-1-reel-test-001-save',
    );
    expect(generated, 1);

    await tester.tap(actionButton('Save'));
    await tester.pump();
    await tester.pump();

    expect(repository.recordedActions, hasLength(3));
    expect(
      repository.recordedActions[2].idempotencyKey,
      'attempt-2-reel-test-001-save',
    );
    expect(generated, 2);
  });

  testWidgets('NestReel surfaces safety-blocked action feedback', (
    tester,
  ) async {
    final repository = _FakeNestReelRepository(
      blockedActions: const <String>{'save'},
    );

    await tester.pumpWidget(
      MaterialApp(home: FypReelsShell(repository: repository)),
    );
    await tester.pump();

    await tester.drag(mainScroll(), const Offset(0, -1200));
    await tester.pump();
    await tester.ensureVisible(actionButton('Save'));
    await tester.pump();
    await tester.tap(actionButton('Save'));
    await tester.pump();
    await tester.pump();

    expect(repository.recordedActions, hasLength(1));
    expect(repository.recordedActions.single.action, 'save');
    expect(repository.recordedActions.single.amount, isNull);
    expect(
      find.text('Save paused. This content is under review.'),
      findsOneWidget,
    );
    expect(
      semanticsLabelContaining('NestReel Save blocked feedback'),
      findsOneWidget,
    );
    final pausedButton = tester.widget<OutlinedButton>(
      actionButton('In review'),
    );
    expect(pausedButton.onPressed, isNull);
  });

  testWidgets('NestReel keeps report feedback feed-neutral', (tester) async {
    final repository = _FakeNestReelRepository();

    await tester.pumpWidget(
      MaterialApp(home: FypReelsShell(repository: repository)),
    );
    await tester.pump();

    await tester.drag(mainScroll(), const Offset(0, -1200));
    await tester.pump();
    await tester.ensureVisible(actionButton('Report'));
    await tester.pump();
    await tester.tap(actionButton('Report'));
    await tester.pump();
    await tester.pump();

    expect(repository.recordedActions.single.action, 'report');
    expect(
      find.text('Report received. This does not change the care feed.'),
      findsOneWidget,
    );
  });
}

class _FailingNestReelRepository extends NestReelRepository {
  _FailingNestReelRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<NestReelFeedResponse> fetchFeed({
    String category = 'vively',
    String? cursor,
    int limit = 5,
  }) async {
    throw StateError('offline');
  }
}

class _EmptyNestReelRepository extends NestReelRepository {
  _EmptyNestReelRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<NestReelFeedResponse> fetchFeed({
    String category = 'vively',
    String? cursor,
    int limit = 5,
  }) async {
    return NestReelFeedResponse(
      strategy: 'vertical_contextual_continuity',
      category: category,
      generatedAt: '2026-05-27T00:00:00.000Z',
      maxDurationSeconds: 180,
      items: const <NestReelFeedItem>[],
    );
  }
}

class _FlakyNestReelRepository extends NestReelRepository {
  _FlakyNestReelRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  var attempts = 0;

  @override
  Future<NestReelFeedResponse> fetchFeed({
    String category = 'vively',
    String? cursor,
    int limit = 5,
  }) async {
    attempts += 1;
    if (attempts > 1) {
      throw StateError('offline');
    }

    return _feedResponse(category: category);
  }
}

class _FakeNestReelRepository extends NestReelRepository {
  _FakeNestReelRepository({this.blockedActions = const <String>{}})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final recordedActions = <_RecordedNestReelAction>[];
  final Set<String> blockedActions;

  @override
  Future<NestReelFeedResponse> fetchFeed({
    String category = 'vively',
    String? cursor,
    int limit = 5,
  }) async {
    return _feedResponse(category: category);
  }

  @override
  Future<NestReelActionResult> recordAction(
    String reelId, {
    required String action,
    num? amount,
    String? userId,
    NestReelActionAttempt? attempt,
  }) async {
    recordedActions.add(
      _RecordedNestReelAction(
        reelId: reelId,
        action: action,
        amount: amount,
        idempotencyKey: attempt?.idempotencyKey,
      ),
    );

    final accepted = !blockedActions.contains(action);
    return _actionResult(action: action, accepted: accepted, reelId: reelId);
  }
}

class _PendingNestReelRepository extends NestReelRepository {
  _PendingNestReelRepository(this.completer)
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final Completer<NestReelActionResult> completer;
  final recordedActions = <_RecordedNestReelAction>[];

  @override
  Future<NestReelFeedResponse> fetchFeed({
    String category = 'vively',
    String? cursor,
    int limit = 5,
  }) async {
    return _feedResponse(category: category);
  }

  @override
  Future<NestReelActionResult> recordAction(
    String reelId, {
    required String action,
    num? amount,
    String? userId,
    NestReelActionAttempt? attempt,
  }) async {
    recordedActions.add(
      _RecordedNestReelAction(
        reelId: reelId,
        action: action,
        amount: amount,
        idempotencyKey: attempt?.idempotencyKey,
      ),
    );

    return completer.future;
  }
}

class _RetryingNestReelRepository extends NestReelRepository {
  _RetryingNestReelRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final recordedActions = <_RecordedNestReelAction>[];

  @override
  Future<NestReelFeedResponse> fetchFeed({
    String category = 'vively',
    String? cursor,
    int limit = 5,
  }) async {
    return _feedResponse(category: category);
  }

  @override
  Future<NestReelActionResult> recordAction(
    String reelId, {
    required String action,
    num? amount,
    String? userId,
    NestReelActionAttempt? attempt,
  }) async {
    recordedActions.add(
      _RecordedNestReelAction(
        reelId: reelId,
        action: action,
        amount: amount,
        idempotencyKey: attempt?.idempotencyKey,
      ),
    );

    if (recordedActions.length == 1) {
      throw StateError('offline');
    }

    return _actionResult(action: action, accepted: true, reelId: reelId);
  }
}

NestReelFeedResponse _feedResponse({String category = 'vively'}) {
  return NestReelFeedResponse(
    strategy: 'vertical_contextual_continuity',
    category: category,
    generatedAt: '2026-05-27T00:00:00.000Z',
    maxDurationSeconds: 180,
    items: [
      NestReelFeedItem(
        id: 'reel-test-001',
        title: 'Clinic questions before a checkup',
        caption:
            'Educational-first prompt with professional escalation and no diagnosis.',
        category: category,
        adjacentCategory: NestReelFeedContinuity.adjacentCategory(
          category,
          NestReelCategoryDirection.next,
        ).id,
        durationSeconds: 72,
        creator: NestReelCreatorSummary(
          id: 'creator-test-001',
          displayName: 'Dr. Test Creator',
          trustTier: 'verified_educator',
          verified: true,
        ),
        tags: ['doctor', 'questions'],
        thumbnailTone: 'blue',
        aiConfidence: 0.84,
        professionalEscalationAvailable: true,
        moderation: _approvedModeration(),
        visibility: _testVisibility(),
      ),
    ],
  );
}

class _RecordedNestReelAction {
  const _RecordedNestReelAction({
    required this.reelId,
    required this.action,
    this.amount,
    this.idempotencyKey,
  });

  final String reelId;
  final String action;
  final num? amount;
  final String? idempotencyKey;
}

NestReelActionResult _actionResult({
  required String action,
  required bool accepted,
  String reelId = 'reel-test-001',
}) {
  return NestReelActionResult(
    reelId: reelId,
    action: action,
    accepted: accepted,
    visibility: _testVisibility(),
    moderation: accepted ? _approvedModeration() : _blockedModeration(),
  );
}

NestReelModerationSummary _approvedModeration() {
  return const NestReelModerationSummary(
    status: 'approved',
    healthClaimReviewRequired: true,
    amplificationAllowed: true,
    publicLabel: 'Verified Educator',
  );
}

NestReelModerationSummary _blockedModeration() {
  return const NestReelModerationSummary(
    status: 'rejected',
    healthClaimReviewRequired: true,
    amplificationAllowed: false,
    publicLabel: 'Care review active',
  );
}

NestReelVisibility _testVisibility() {
  return const NestReelVisibility(
    poweredBy: 'nestpulse',
    ordering: 'healthcare_safety_ranked',
  );
}
