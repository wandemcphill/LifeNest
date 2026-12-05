import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_registry.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/features/awareness/ui/awareness_blood_shell.dart';
import 'package:lifenest_mobile/features/consultations/consultations.dart';
import 'package:lifenest_mobile/features/health_ai/health_ai.dart';
import 'package:lifenest_mobile/features/health_vault/health_vault.dart';
import 'package:lifenest_mobile/features/medical/medical.dart';
import 'package:lifenest_mobile/features/notifications/data/notifications_repository.dart';
import 'package:lifenest_mobile/features/notifications/models/lifenest_notification.dart';
import 'package:lifenest_mobile/features/protected_transactions/protected_transactions.dart';
import 'package:lifenest_mobile/features/nextgen/data/nextgen_repository.dart';
import 'package:lifenest_mobile/features/landing/ui/signed_out_landing.dart';
import 'package:lifenest_mobile/features/creator_studio/screens/creator_library_screens.dart';
import 'package:lifenest_mobile/features/discovery/ui/discovery_highlights_screen.dart';
import 'package:lifenest_mobile/features/discovery/ui/topic_detail_screen.dart';
import 'package:lifenest_mobile/features/districts/ui/district_detail_screen.dart';
import 'package:lifenest_mobile/features/districts/ui/district_experience_home.dart';
import 'package:lifenest_mobile/features/feed/ui/fyp_reels_shell.dart';
import 'package:lifenest_mobile/features/home/ui/home_feed_shell.dart';
import 'package:lifenest_mobile/features/navigation/ui/deep_link_fallback.dart';
import 'package:lifenest_mobile/features/rooms/ui/live_rooms_board.dart';
import 'package:lifenest_mobile/features/Vively/ui/vively_home_screen.dart';
import 'package:lifenest_mobile/features/rooms/ui/live_room_stage_screens.dart';
import 'package:lifenest_mobile/features/rooms/ui/replay_status_screens.dart';
import 'package:lifenest_mobile/features/search/ui/global_search_shell.dart';
import 'package:lifenest_mobile/features/support/ui/anonymous_support_thread_screen.dart';
import 'package:lifenest_mobile/features/route_previews/route_previews.dart';
import 'package:lifenest_mobile/features/storefronts/ui/member_checkout_screen.dart';
import 'package:lifenest_mobile/features/storefronts/ui/order_status_screen.dart';
import 'package:lifenest_mobile/features/storefronts/ui/product_detail_screen.dart';
import 'package:lifenest_mobile/features/wallet/ui/wallet_route_screens.dart';

void main() {
  test('dispatcher can generate every registered screen route', () {
    for (final route in LifeNestUiRouteRegistry.routes) {
      final demoLocation = LifeNestRouteDispatcher.demoLocationFor(route);
      final generated = LifeNestRouteDispatcher.onGenerateRoute(
        RouteSettings(name: demoLocation),
      );
      final resolution = LifeNestUiRouteRegistry.resolve(demoLocation);

      expect(generated, isA<MaterialPageRoute<void>>());
      expect(generated.settings.name, demoLocation);
      expect(demoLocation, isNot(contains(':')));
      expect(resolution.isFallback, isFalse);
      expect(resolution.route.screenId, route.screenId);
    }
  });

  test('dispatcher summary mirrors the effective registry split', () {
    final summary = LifeNestRouteDispatcher.dispatchSummary;
    final statusCounts = <LifeNestUiRouteStatus, int>{
      for (final status in LifeNestUiRouteStatus.values) status: 0,
    };

    for (final route in LifeNestUiRouteRegistry.routes) {
      statusCounts.update(route.effectiveStatus, (count) => count + 1);
    }

    expect(summary.totalRoutes, 92);
    expect(summary.scaffoldedRoutes, 92);
    expect(summary.plannedPreviewRoutes, 0);
    expect(summary.reviewGatedPlaceholderRoutes, 0);
    expect(summary.previewRoutes, 0);
    expect(summary.isComplete, isTrue);
    expect(
      summary.splitLabel,
      '92 scaffolded / 0 planned previews / 0 review-gated',
    );
    expect(
      statusCounts[LifeNestUiRouteStatus.scaffolded],
      summary.scaffoldedRoutes,
    );
    expect(
      statusCounts[LifeNestUiRouteStatus.sourceOnlyPlanned],
      summary.plannedPreviewRoutes,
    );
    expect(
      statusCounts[LifeNestUiRouteStatus.reviewGatedPlaceholder],
      summary.reviewGatedPlaceholderRoutes,
    );
  });

  test('professional review triage bridge stays out of route registry', () {
    final resolution = LifeNestUiRouteRegistry.resolve(
      professionalReviewTriageRoutePath,
    );

    expect(resolution.isFallback, isTrue);
    expect(resolution.route.screenId, LifeNestUiRouteRegistry.fallbackScreenId);
  });

  test('healthcare provider marketplace resolves to a registered screen', () {
    final resolution = LifeNestUiRouteRegistry.resolve(
      LifeNestRouteDispatcher.healthcareProviderMarketplacePath,
    );

    expect(resolution.isFallback, isFalse);
    expect(resolution.route.screenId, 'S090');
    expect(resolution.route.effectiveStatus, LifeNestUiRouteStatus.scaffolded);
    expect(LifeNestRouteDispatcher.routesToPreview(resolution), isFalse);
  });

  test('unknown routes open the deep-link fallback instead of a preview', () {
    final unknown = LifeNestUiRouteRegistry.resolve('/not-a-real-route');
    expect(unknown.isFallback, isTrue);
    expect(LifeNestRouteDispatcher.routesToPreview(unknown), isFalse);
    final unknownWidget = LifeNestRouteDispatcher.buildRoute(
      unknown,
      routeLocation: '/not-a-real-route',
    );
    expect(unknownWidget, isA<DeepLinkFallbackScreen>());
    expect(
      (unknownWidget as DeepLinkFallbackScreen).fallback?.reason,
      LifeNestDeepLinkFallbackReason.unknownRoute,
    );
    expect(unknownWidget, isNot(isA<LifeNestRoutePreviewScreen>()));

    final empty = LifeNestUiRouteRegistry.resolve('  ');
    expect(LifeNestRouteDispatcher.routesToPreview(empty), isFalse);
    final emptyWidget = LifeNestRouteDispatcher.buildRoute(empty);
    expect(emptyWidget, isA<DeepLinkFallbackScreen>());
    expect(
      (emptyWidget as DeepLinkFallbackScreen).fallback?.reason,
      LifeNestDeepLinkFallbackReason.emptyLocation,
    );
  });

  test('home, rooms, and support routes use distinct surfaces', () {
    Widget childOf(String location) {
      final widget = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve(location),
        routeLocation: location,
      );
      expect(widget, isA<LifeNestRoutedSurfaceFrame>());
      return (widget as LifeNestRoutedSurfaceFrame).child;
    }

    expect(childOf('/feed/home'), isA<HomeFeedShell>());
    expect(childOf('/districts/wellness'), isNot(isA<HomeFeedShell>()));

    final lobby = childOf('/live');
    expect(lobby, isA<LiveRoomsBoard>());
    expect((lobby as LiveRoomsBoard).focus, LiveRoomsBoardFocus.liveRooms);

    final groups = childOf('/support/groups');
    expect(groups, isA<LiveRoomsBoard>());
    expect((groups as LiveRoomsBoard).focus, LiveRoomsBoardFocus.supportGroups);

    final replays = childOf('/replays');
    expect(replays, isA<LiveRoomsBoard>());
    expect((replays as LiveRoomsBoard).focus, LiveRoomsBoardFocus.replays);

    final detail = childOf('/support/groups/group-1') as SupportGroupPage;
    expect(detail.liveSession, isFalse);
    expect(detail.groupId, 'group-1');

    final live = childOf('/support/groups/group-1/live') as SupportGroupPage;
    expect(live.liveSession, isTrue);
    expect(live.groupId, 'group-1');
  });

  testWidgets('wellness home route opens Vively', (tester) async {
    final widget = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/districts/wellness'),
      routeLocation: '/districts/wellness',
    );
    await tester.pumpWidget(
      MaterialApp(home: (widget as LifeNestRoutedSurfaceFrame).child),
    );
    await tester.pump();

    expect(find.byType(VivelyHomeScreen), findsOneWidget);
    expect(find.byType(HomeFeedShell), findsNothing);
  });

  testWidgets('healthcare provider marketplace bridge uses route dependencies', (
    tester,
  ) async {
    final repository = _RouteProviderMarketplaceRepository();

    await tester.pumpWidget(
      MaterialApp(
        initialRoute:
            '${LifeNestRouteDispatcher.healthcareProviderMarketplacePath}?professionalId=professional-route-1',
        onGenerateRoute:
            LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
              LifeNestRouteDependencies(
                healthcareProviderMarketplaceRepository: repository,
                startSignedIn: true,
              ),
            ),
      ),
    );
    await tester.pumpAndSettle();

    expect(repository.loadedProfessionalIds, ['professional-route-1']);
    expect(find.byType(HealthcareProviderMarketplaceScreen), findsOneWidget);
  });

  test('dispatcher preview decision follows effective route status', () {
    for (final route in LifeNestUiRouteRegistry.routes) {
      final resolution = LifeNestUiRouteRegistry.resolve(
        LifeNestRouteDispatcher.demoLocationFor(route),
      );
      final shouldPreviewRoute =
          route.effectiveStatus != LifeNestUiRouteStatus.scaffolded;
      final shouldRenderPreviewSurface =
          route.effectiveStatus == LifeNestUiRouteStatus.sourceOnlyPlanned ||
          resolution.isFallback;
      final widget = LifeNestRouteDispatcher.buildRoute(resolution);

      expect(
        LifeNestRouteDispatcher.routesToPreview(resolution),
        shouldPreviewRoute,
        reason:
            '${route.screenId} ${route.screenName} should route according to '
            'its effective status.',
      );
      expect(
        widget is LifeNestRoutePreviewScreen,
        shouldRenderPreviewSurface,
        reason:
            '${route.screenId} ${route.screenName} should ${shouldRenderPreviewSurface ? '' : 'not '}'
            'open the route preview surface.',
      );
    }
  });

  test('all effective scaffolded routes build concrete surfaces', () {
    final scaffoldedRoutes = LifeNestUiRouteRegistry.routes
        .where(
          (route) => route.effectiveStatus == LifeNestUiRouteStatus.scaffolded,
        )
        .toList(growable: false);

    expect(scaffoldedRoutes, hasLength(92));

    for (final route in scaffoldedRoutes) {
      final resolution = LifeNestUiRouteRegistry.resolve(
        LifeNestRouteDispatcher.demoLocationFor(route),
      );
      final widget = LifeNestRouteDispatcher.buildRoute(resolution);

      expect(
        widget,
        isNot(isA<LifeNestRoutePreviewScreen>()),
        reason:
            '${route.screenId} ${route.screenName} is scaffolded and should '
            'not render the generic route preview placeholder.',
      );

      if (route.screenId == LifeNestUiRouteRegistry.rootShellScreenId) {
        expect(widget, isA<LifeNestEntryGate>());
      } else if (route.screenId ==
          LifeNestUiRouteRegistry.searchOverlayScreenId) {
        expect(widget, isA<GlobalSearchShell>());
      } else {
        expect(
          widget,
          isA<LifeNestRoutedSurfaceFrame>(),
          reason:
              '${route.screenId} ${route.screenName} should be wrapped in the '
              'routed surface frame.',
        );
      }
    }
  });

  test(
    'storefront checkout and order status dispatch to commerce surfaces',
    () {
      final checkout = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve('/checkout'),
        routeLocation: '/checkout',
      );
      expect(checkout, isA<LifeNestRoutedSurfaceFrame>());
      expect(
        (checkout as LifeNestRoutedSurfaceFrame).child,
        isA<MemberCheckoutScreen>(),
      );

      final status = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve('/orders/order_123/status'),
        routeLocation: '/orders/order_123/status',
      );
      expect(status, isA<LifeNestRoutedSurfaceFrame>());
      final statusChild = (status as LifeNestRoutedSurfaceFrame).child;
      expect(statusChild, isA<OrderStatusScreen>());
      expect((statusChild as OrderStatusScreen).orderId, 'order_123');

      final wallet = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve('/wallet'),
        routeLocation: '/wallet',
      );
      expect(wallet, isA<LifeNestRoutedSurfaceFrame>());
      expect(
        (wallet as LifeNestRoutedSurfaceFrame).child,
        isA<WalletOverviewScreen>(),
      );

      final addMoney = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve('/wallet/add-money?provider=korapay'),
        routeLocation: '/wallet/add-money?provider=korapay',
      );
      final addMoneyChild = (addMoney as LifeNestRoutedSurfaceFrame).child;
      expect(addMoneyChild, isA<AddMoneyScreen>());
      expect((addMoneyChild as AddMoneyScreen).providerCode, 'korapay');

      final providers = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve('/wallet/payments/providers'),
        routeLocation: '/wallet/payments/providers',
      );
      expect(
        (providers as LifeNestRoutedSurfaceFrame).child,
        isA<PaymentProvidersScreen>(),
      );

      final paymentStatus = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve('/payments/pay_123/status'),
        routeLocation: '/payments/pay_123/status',
      );
      final paymentStatusChild =
          (paymentStatus as LifeNestRoutedSurfaceFrame).child;
      expect(paymentStatusChild, isA<PaymentStatusScreen>());
      expect((paymentStatusChild as PaymentStatusScreen).paymentId, 'pay_123');

      final transaction = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve('/wallet/transactions/txn_123'),
        routeLocation: '/wallet/transactions/txn_123',
      );
      final transactionChild =
          (transaction as LifeNestRoutedSurfaceFrame).child;
      expect(transactionChild, isA<TransactionDetailScreen>());
      expect(
        (transactionChild as TransactionDetailScreen).transactionId,
        'txn_123',
      );

      final tips = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve('/wallet/tips'),
        routeLocation: '/wallet/tips',
      );
      expect(
        (tips as LifeNestRoutedSurfaceFrame).child,
        isA<TipsHistoryScreen>(),
      );

      final payoutReview = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve('/wallet/payouts/payout_123/review'),
        routeLocation: '/wallet/payouts/payout_123/review',
      );
      final payoutReviewChild =
          (payoutReview as LifeNestRoutedSurfaceFrame).child;
      expect(payoutReviewChild, isA<PayoutReviewStatusScreen>());
      expect(
        (payoutReviewChild as PayoutReviewStatusScreen).payoutId,
        'payout_123',
      );

      final herbal = LifeNestUiRouteRegistry.resolve(
        '/storefronts/products/product_123',
      );
      expect(herbal.route.screenId, 'S056');
      expect(herbal.isReviewGated, isFalse);
      expect(herbal.route.effectiveStatus, LifeNestUiRouteStatus.scaffolded);
      final herbalSurface = LifeNestRouteDispatcher.buildRoute(
        herbal,
        routeLocation: '/storefronts/products/product_123',
      );
      expect(
        (herbalSurface as LifeNestRoutedSurfaceFrame).child,
        isA<ProductDetailScreen>(),
      );
    },
  );

  test('protected transaction routes dispatch to focused surfaces', () {
    final expectations = <String, Type>{
      '/protected-checkout': ProtectedCheckoutScreen,
      '/protected-transactions/protected-demo': EscrowDetailScreen,
      '/protected-transactions/protected-demo/release': EscrowReleaseScreen,
      '/protected-transactions/protected-demo/dispute': ProtectedDisputeScreen,
      '/visit-safety': VisitSafetyScreen,
    };

    for (final entry in expectations.entries) {
      final resolution = LifeNestUiRouteRegistry.resolve(entry.key);
      final widget = LifeNestRouteDispatcher.buildRoute(
        resolution,
        routeLocation: entry.key,
      );

      expect(widget, isA<LifeNestRoutedSurfaceFrame>());
      final frame = widget as LifeNestRoutedSurfaceFrame;
      expect(frame.child.runtimeType, entry.value);
      final child = frame.child;
      if (child is EscrowDetailScreen) {
        expect(child.transactionId, 'protected-demo');
      }
      if (child is EscrowReleaseScreen) {
        expect(child.transactionId, 'protected-demo');
      }
      if (child is ProtectedDisputeScreen) {
        expect(child.transactionId, 'protected-demo');
      }
    }
  });

  test('feed room and creator routes dispatch concrete shells', () {
    LifeNestRoutedSurfaceFrame frameFor(String location) {
      final widget = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve(location),
        routeLocation: location,
      );
      expect(widget, isA<LifeNestRoutedSurfaceFrame>());
      return widget as LifeNestRoutedSurfaceFrame;
    }

    final forYou = frameFor('/feed/for-you').child as FypReelsShell;
    expect(forYou.followingMode, isFalse);

    expect(frameFor('/feed').child, isA<FypReelsShell>());
    expect(frameFor('/feed/following').child, isA<FollowingFeedScreen>());
    expect(
      frameFor('/discovery/highlights').child,
      isA<DiscoveryHighlightsScreen>(),
    );

    final district = frameFor('/districts/demo').child as DistrictDetailScreen;
    expect(district.districtId, 'demo');
    final topic = frameFor('/topics/topic_demo').child as TopicDetailScreen;
    expect(topic.topicId, 'topic_demo');

    final host =
        frameFor('/live/rooms/room_demo/host').child as LiveRoomHostScreen;
    expect(host.roomId, 'room_demo');
    final request =
        frameFor('/live/rooms/room_demo/request-to-speak').child
            as RequestToSpeakScreen;
    expect(request.roomId, 'room_demo');

    final thread =
        frameFor('/support/threads/thread_demo/anonymous').child
            as AnonymousSupportThreadScreen;
    expect(thread.threadId, 'thread_demo');

    final processing =
        frameFor('/replays/replay_demo/processing').child
            as ReplayProcessingScreen;
    expect(processing.replayId, 'replay_demo');
    final locked =
        frameFor('/replays/replay_demo/locked').child as ReplayLockedScreen;
    expect(locked.replayId, 'replay_demo');

    expect(frameFor('/creator/content').child, isA<CreatorContentScreen>());
    expect(
      frameFor('/creator/scheduling').child,
      isA<CreatorSchedulingScreen>(),
    );
  });

  testWidgets(
    'missing ids and the anonymous thread stay unavailable without escalation',
    (tester) async {
      await tester.pumpWidget(
        const MaterialApp(home: DistrictDetailScreen(districtId: '')),
      );
      expect(find.text('District unavailable'), findsOneWidget);
      expect(find.byType(DistrictExperienceHome), findsNothing);

      await tester.pumpWidget(
        const MaterialApp(home: DistrictDetailScreen(districtId: 'nextgen')),
      );
      expect(find.text('District unavailable'), findsOneWidget);
      expect(find.byType(DistrictExperienceHome), findsNothing);

      await tester.pumpWidget(
        const MaterialApp(home: TopicDetailScreen(topicId: ' ')),
      );
      expect(find.text('Topic unavailable'), findsOneWidget);

      await tester.pumpWidget(
        const MaterialApp(home: LiveRoomHostScreen(roomId: '')),
      );
      expect(find.text('Room unavailable'), findsOneWidget);

      await tester.pumpWidget(
        const MaterialApp(home: RequestToSpeakScreen(roomId: '')),
      );
      expect(find.text('Room unavailable'), findsOneWidget);

      await tester.pumpWidget(
        const MaterialApp(home: ReplayProcessingScreen(replayId: '')),
      );
      expect(find.text('Replay unavailable'), findsOneWidget);

      await tester.pumpWidget(
        const MaterialApp(home: ReplayLockedScreen(replayId: '')),
      );
      expect(find.text('Replay unavailable'), findsOneWidget);

      await tester.pumpWidget(
        const MaterialApp(home: AnonymousSupportThreadScreen(threadId: '')),
      );
      expect(find.text('Thread unavailable'), findsOneWidget);

      await tester.pumpWidget(
        const MaterialApp(
          home: AnonymousSupportThreadScreen(threadId: 'thread_demo'),
        ),
      );
      expect(find.text('Messages unavailable'), findsOneWidget);
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byType(OutlinedButton), findsNothing);
      expect(find.byType(TextButton), findsNothing);
      expect(
        find.byWidgetPredicate((widget) {
          final data = widget is Text ? widget.data : null;
          return data != null && data.toLowerCase().contains('crisis');
        }),
        findsNothing,
      );

      await tester.pumpWidget(const MaterialApp(home: CreatorContentScreen()));
      expect(find.text('No content listed'), findsOneWidget);

      await tester.pumpWidget(
        const MaterialApp(home: CreatorSchedulingScreen()),
      );
      expect(find.text('No sessions scheduled'), findsOneWidget);
    },
  );

  test('unlocked care routes build concrete surfaces instead of locks', () {
    for (final screenId in <String>[
      'S008',
      'S019',
      'S020',
      'S021',
      'S056',
      'S060',
      'S067',
      'S071',
      'S079',
    ]) {
      final route = LifeNestUiRouteRegistry.findByScreenId(screenId)!;
      final location = LifeNestRouteDispatcher.demoLocationFor(route);
      final resolution = LifeNestUiRouteRegistry.resolve(location);
      final widget = LifeNestRouteDispatcher.buildRoute(
        resolution,
        routeLocation: location,
      );
      expect(route.isReviewGated, isFalse);
      expect(widget.runtimeType.toString(), isNot(contains('LockedCare')));
      expect(widget.runtimeType.toString(), isNot(contains('RoutePreview')));
    }

    expect(
      LifeNestUiRouteRegistry.routes.where((route) => route.isReviewGated),
      isEmpty,
    );
  });

  testWidgets('screen map opens registered routes', (tester) async {
    final walletRouteCard = find.byKey(const ValueKey('route-card-S045'));

    tester.view.physicalSize = const Size(900, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        initialRoute: LifeNestRouteDispatcher.routeCatalogPath,
        onGenerateRoute: _previewSignedInRoutes,
      ),
    );

    expect(find.text('LifeNest Screen Map'), findsOneWidget);
    expect(find.text('92-screen navigable prototype'), findsOneWidget);

    await tester.scrollUntilVisible(walletRouteCard, 400);
    final catalogScroll = find.byType(Scrollable).first;
    for (var attempt = 0; attempt < 40; attempt += 1) {
      final top = tester.getTopLeft(walletRouteCard).dy;
      if (top > 96 && top < 640) {
        break;
      }
      await tester.drag(catalogScroll, Offset(0, top > 640 ? -280 : 280));
      await tester.pumpAndSettle();
    }

    expect(walletRouteCard, findsOneWidget);

    await tester.tap(walletRouteCard);
    await tester.pumpAndSettle();

    expect(find.text('Wallet'), findsOneWidget);
    expect(find.text('Wave 4 Creator Commerce'), findsNothing);
  });

  testWidgets('crisis support opens live destinations', (tester) async {
    await tester.pumpWidget(
      MaterialApp(initialRoute: '/crisis', onGenerateRoute: _lockedRoutes()),
    );
    await tester.pumpAndSettle();

    expect(find.text('Crisis Support'), findsWidgets);
    expect(find.text('This route is unavailable.'), findsNothing);
    expect(find.text('Consent is not granted'), findsNothing);
  });

  testWidgets('unlocked care routes open without locked gate copy', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1200, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final unlockedRoutes = LifeNestUiRouteRegistry.routes
        .where(
          (route) => <String>{
            'S019',
            'S021',
            'S060',
            'S071',
            'S079',
          }.contains(route.screenId),
        )
        .toList(growable: false);

    expect(unlockedRoutes, hasLength(5));

    for (final route in unlockedRoutes) {
      await tester.pumpWidget(
        MaterialApp(
          key: ValueKey('unlocked-${route.screenId}'),
          initialRoute: LifeNestRouteDispatcher.demoLocationFor(route),
          onGenerateRoute: _lockedRoutes(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text(route.screenName), findsWidgets);
      expect(find.text('Consent is not granted'), findsNothing);
      expect(find.text('This route is unavailable.'), findsNothing);
    }
  });

  testWidgets('auth welcome opens the unlocked welcome surface', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/auth/welcome',
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Welcome'), findsWidgets);
    expect(find.text('Source-only planned'), findsNothing);
    expect(find.text('This route is unavailable.'), findsNothing);
  });

  testWidgets(
    'analytics routes use analytics shell instead of commerce shell',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          initialRoute: '/analytics',
          onGenerateRoute: _previewSignedInRoutes,
        ),
      );

      expect(find.text('Analytics Overview'), findsOneWidget);
      expect(find.text('Platform analytics'), findsOneWidget);
      await tester.pumpAndSettle();
      expect(find.text('Wave 4 Creator Commerce'), findsNothing);
      expect(find.textContaining('readiness'), findsNothing);
      expect(
        find.text('Report unavailable').evaluate().isNotEmpty ||
            find.text('Report empty').evaluate().isNotEmpty ||
            find.text('Analytics data unavailable').evaluate().isNotEmpty ||
            find.text('Totals').evaluate().isNotEmpty ||
            find.text('Events').evaluate().isNotEmpty,
        isTrue,
      );
    },
  );

  testWidgets('standalone ecosystem routes open concrete health surfaces', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        initialRoute: LifeNestRouteDispatcher.healthVaultPath,
        onGenerateRoute: _previewSignedInRoutes,
      ),
    );

    expect(find.byType(HealthVaultShell), findsOneWidget);
    expect(find.text('Health Vault'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('awareness-route'),
        initialRoute: LifeNestRouteDispatcher.awarenessPath,
        onGenerateRoute: _previewSignedInRoutes,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(AwarenessBloodShell), findsOneWidget);
    expect(find.text('Community health campaigns'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('provider-marketplace-route'),
        initialRoute: LifeNestRouteDispatcher.healthcareProviderMarketplacePath,
        onGenerateRoute: _previewSignedInRoutes,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(HealthcareProviderMarketplaceScreen), findsOneWidget);
    expect(find.text('Provider workspace unavailable'), findsOneWidget);
    expect(find.text('Healthcare provider profile'), findsNothing);
  });

  testWidgets(
    'medical provider discovery route preserves report query context',
    (tester) async {
      tester.view.physicalSize = const Size(900, 1200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final repository = _FakeProviderDiscoveryRepository(
        result: _providerDiscoveryResult(),
      );

      await tester.pumpWidget(
        MaterialApp(
          initialRoute:
              '/medical/search-documents/search?source=report_interpretation'
              '&reportId=report-route'
              '&district=Lagos%20Mainland'
              '&type=laboratory'
              '&radius=15',
          onGenerateRoute:
              LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
                LifeNestRouteDependencies(
                  medicalProviderDiscoveryRepository: repository,
                  startSignedIn: true,
                ),
              ),
        ),
      );
      await tester.pumpAndSettle();

      expect(repository.lastQuery?.source, 'report_interpretation');
      expect(repository.lastQuery?.reportId, 'report-route');
      expect(repository.lastQuery?.district, 'Lagos Mainland');
      expect(repository.lastQuery?.type, isNull);
      expect(repository.lastQuery?.radiusKm, 15);
      expect(
        find.byType(MedicalProviderDiscoveryResultsScreen),
        findsOneWidget,
      );
      expect(find.text('Routed Review Doctor'), findsOneWidget);
      expect(find.text('Routed Review Lab'), findsNothing);
    },
  );

  testWidgets(
    'health AI report interpretation route creates metadata-only request',
    (tester) async {
      tester.view.physicalSize = const Size(900, 1400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final repository = _FakeReportInterpretationRepository(
        interpretation: _routeInterpretation(),
      );

      await tester.pumpWidget(
        MaterialApp(
          initialRoute:
              '/health-ai/report-interpretation?reportId=report-route'
              '&sourceLabel=Annual%20report%20metadata'
              '&sourceType=lab_result'
              '&fileName=annual-labs.pdf'
              '&issuerName=Mainland%20Diagnostics'
              '&extractedText=raw-body-ignored',
          onGenerateRoute:
              LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
                LifeNestRouteDependencies(
                  reportInterpretationRepository: repository,
                  startSignedIn: true,
                ),
              ),
        ),
      );
      await tester.pumpAndSettle();

      final body = repository.lastRequest?.toJson();
      expect(body, isNotNull);
      expect(body, containsPair('reportId', 'report-route'));
      expect(body, containsPair('sourceLabel', 'Annual report metadata'));
      expect(body, containsPair('sourceType', 'lab_result'));
      expect(body, containsPair('professionalReviewRequested', true));
      expect(body?.containsKey('extractedText'), isFalse);
      expect(find.byType(HealthAiReportInterpretationScreen), findsOneWidget);
      expect(find.text('Metadata-only AI interpretation'), findsOneWidget);
      expect(find.text('Route interpretation summary'), findsOneWidget);
    },
  );

  testWidgets(
    'professional review triage route keeps report context and sends safe body',
    (tester) async {
      tester.view.physicalSize = const Size(900, 1400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final repository = _FakeProfessionalReviewTriageRepository(
        result: const ProfessionalReviewTriageResult(
          symptom: 'pregnancy review',
          suggestedSpecialist: 'Gynecologist',
        ),
      );

      await tester.pumpWidget(
        MaterialApp(
          initialRoute:
              '/consultations/triage/specialist?source=report_interpretation'
              '&reportId=report-route'
              '&symptom=pregnancy%20review'
              '&diagnosis=ignored'
              '&treatment=ignored'
              '&extractedText=ignored',
          onGenerateRoute:
              LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
                LifeNestRouteDependencies(
                  nextGenRepository: _ConsentStatusRepository(),
                  professionalReviewTriageRepository: repository,
                  startSignedIn: true,
                ),
              ),
        ),
      );
      await tester.pumpAndSettle();

      expect(repository.lastQuery?.source, 'report_interpretation');
      expect(repository.lastQuery?.reportId, 'report-route');
      expect(repository.lastQuery?.symptom, 'pregnancy review');
      expect(repository.lastQuery?.toApiBody(), {
        'symptom': 'pregnancy review',
      });
      expect(repository.lastQuery?.toApiQueryParameters(), {
        'source': 'report_interpretation',
        'reportId': 'report-route',
      });
      expect(repository.lastQuery?.toApiBody().containsKey('diagnosis'), false);
      expect(find.byType(ProfessionalReviewTriageScreen), findsOneWidget);
      expect(find.text('Professional review triage'), findsWidgets);
      expect(find.text('Gynecologist'), findsOneWidget);
      expect(find.text('Find approved providers'), findsOneWidget);
    },
  );

  testWidgets(
    'notifications route hydrates repository-backed pacing UX from providers',
    (tester) async {
      tester.view.physicalSize = const Size(1000, 1200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final providers = LifeNestProviders.local();
      final notifications = _FakeNotificationsRepository(
        notifications: const <LifeNestNotification>[
          LifeNestNotification(
            id: 'route-notification-1',
            userId: 'route-user',
            type: 'support_thread_update',
            title: 'Routed pacing update',
            body: 'A repository-backed route can show paced alerts.',
            channels: <String>['in_app'],
            priority: NotificationPriority.high,
            tags: <String>['support'],
            safetyCritical: false,
            pacing: NotificationPacing(
              priority: NotificationPriority.high,
              safetyCritical: false,
              deferPolicy: NotificationDeferPolicy.respectQuietHours,
              quietHours: NotificationQuietHours(
                active: true,
                startsAt: '22:00',
                endsAt: '07:00',
                timezone: 'Africa/Lagos',
              ),
              deferred: true,
              deferUntil: '2026-05-29T06:00:00.000Z',
            ),
            status: NotificationStatus.queued,
            createdAt: '2026-05-28T10:00:00.000Z',
            scheduledFor: '2026-05-29T06:00:00.000Z',
          ),
        ],
      );
      providers.notificationsRepository.overrideWith(notifications);

      await tester.pumpWidget(
        MaterialApp(
          initialRoute: '/notifications',
          onGenerateRoute: LifeNestRouteDispatcher.onGenerateRouteWithProviders(
            providers,
            notificationUserId: 'route-user',
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(notifications.lastUserId, 'route-user');
      expect(find.text('Notifications Inbox'), findsOneWidget);
      expect(find.text('Routed pacing update'), findsOneWidget);
      expect(find.text('Deferred'), findsOneWidget);
      expect(
        find.text('Quiet hours active: waits until 2026-05-29 06:00 UTC.'),
        findsOneWidget,
      );
      expect(find.text('Dr. Funke Okafor is LIVE'), findsNothing);
    },
  );

  testWidgets('notifications and creator routes use concrete shells', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('notifications-route'),
        initialRoute: '/notifications',
        onGenerateRoute: _previewSignedInRoutes,
      ),
    );

    expect(find.text('Notifications Inbox'), findsOneWidget);
    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Wave 4 Creator Commerce'), findsNothing);

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('creator-preview-route'),
        initialRoute: '/creators/creator_demo/preview',
        onGenerateRoute: _previewSignedInRoutes,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Creator Profile Preview'), findsOneWidget);
    expect(find.text('Creator unavailable'), findsOneWidget);
    expect(find.text('Wave 4 Creator Commerce'), findsNothing);

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('creator-studio-route'),
        initialRoute: '/creator/studio',
        onGenerateRoute: _previewSignedInRoutes,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Creator Studio Home'), findsOneWidget);
    expect(find.text('Creator Studio'), findsOneWidget);
    expect(find.text('Wave 4 Creator Commerce'), findsNothing);
  });
}

class _FakeNotificationsRepository extends NotificationsRepository {
  _FakeNotificationsRepository({required this.notifications})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final List<LifeNestNotification> notifications;
  String? lastUserId;

  @override
  Future<List<LifeNestNotification>> listNotifications({
    String? userId,
    NotificationStatus? status,
  }) async {
    lastUserId = userId;
    return notifications;
  }
}

class _FakeProviderDiscoveryRepository
    extends MedicalProviderDiscoveryRepository {
  _FakeProviderDiscoveryRepository({required this.result})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final MedicalProviderDiscoveryResult result;
  MedicalProviderDiscoveryQuery? lastQuery;

  @override
  Future<MedicalProviderDiscoveryResult> searchApprovedProviders(
    MedicalProviderDiscoveryQuery query,
  ) async {
    lastQuery = query;
    return result;
  }
}

class _FakeReportInterpretationRepository
    extends ReportInterpretationRepository {
  _FakeReportInterpretationRepository({required this.interpretation})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final ReportInterpretation interpretation;
  CreateReportInterpretationRequest? lastRequest;

  @override
  Future<ReportInterpretation> createReportInterpretation(
    CreateReportInterpretationRequest request,
  ) async {
    lastRequest = request;
    return interpretation;
  }
}

class _FakeProfessionalReviewTriageRepository
    extends ProfessionalReviewTriageRepository {
  _FakeProfessionalReviewTriageRepository({required this.result})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final ProfessionalReviewTriageResult result;
  ProfessionalReviewTriageQuery? lastQuery;

  @override
  Future<ProfessionalReviewTriageResult> suggestSpecialist(
    ProfessionalReviewTriageQuery query,
  ) async {
    lastQuery = query;
    return result;
  }
}

class _RouteProviderMarketplaceRepository
    extends HealthcareProviderMarketplaceRepository {
  _RouteProviderMarketplaceRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final List<String> loadedProfessionalIds = [];

  @override
  Future<HealthcareProviderMarketplaceSnapshot> loadWorkspace(
    String professionalId, {
    HealthcareProviderAvailabilitySlotQuery slotQuery =
        const HealthcareProviderAvailabilitySlotQuery(),
  }) async {
    loadedProfessionalIds.add(professionalId);
    return HealthcareProviderMarketplaceSnapshot.fallback();
  }
}

ReportInterpretation _routeInterpretation() {
  return ReportInterpretation.fromJson({
    'id': 'interpretation-route',
    'reportId': 'report-route',
    'generatedAt': '2026-05-27T10:30:00.000Z',
    'sourceLabel': 'Annual report metadata',
    'sourceType': 'lab_result',
    'summary': 'Route interpretation summary',
    'observations': ['Metadata-only report context ready for review.'],
    'suggestedQuestions': ['What should I ask a professional?'],
    'safetyNotes': ['not a diagnosis'],
    'professionalReviewRequested': true,
    'confidenceDisclosure': {
      'context': 'report_interpretation',
      'confidence': 0.52,
      'level': 'moderate',
      'label': 'Moderate educational confidence',
      'nonDiagnosticCopy': reportInterpretationNonDiagnosticCopy,
      'professionalEscalationAvailable': true,
      'escalationLabel': 'Review with professional',
      'escalationRoute':
          '/consultations/triage/specialist?source=report_interpretation&reportId=report-route',
      'providerDiscoveryHint': reportInterpretationProviderDiscoveryCopy,
      'providerDiscoveryRoute':
          '/medical/search-documents/search?source=report_interpretation&reportId=report-route',
      'generatedAt': '2026-05-27T10:30:00.000Z',
      'reasons': ['metadata_complete'],
    },
  });
}

MedicalProviderDiscoveryResult _providerDiscoveryResult() {
  return MedicalProviderDiscoveryResult.fromJson({
    'providerDiscovery': {
      'mode': 'professional_review',
      'allowedTypes': ['professional', 'hospital'],
      'queryContext': {
        'source': 'report_interpretation',
        'reportId': 'report-route',
        'district': 'Lagos Mainland',
      },
      'safetyCopy': medicalProviderDiscoverySafetyCopy,
    },
    'search': {
      'query': 'review',
      'filters': {'district': 'Lagos Mainland'},
      'ranking': const <String, Object?>{},
      'results': [
        {
          'id': 'medical:professional:routed',
          'type': 'professional',
          'title': 'Routed Review Doctor',
          'district': 'Lagos Mainland',
          'verified': true,
          'approved': true,
          'approvalStatus': 'approved',
          'moderationSafe': true,
          'score': 0.95,
          'textScore': 0.72,
        },
        {
          'id': 'medical:laboratory:routed',
          'type': 'laboratory',
          'title': 'Routed Review Lab',
          'district': 'Lagos Mainland',
          'verified': true,
          'approved': true,
          'approvalStatus': 'approved',
          'moderationSafe': true,
          'score': 0.8,
          'textScore': 0.6,
        },
      ],
    },
  });
}

RouteFactory _lockedRoutes() {
  return LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
    LifeNestRouteDependencies(
      nextGenRepository: _ConsentStatusRepository(),
      startSignedIn: true,
    ),
  );
}

final _previewSignedInRoutes =
    LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
      LifeNestRouteDependencies.fromProviders(
        LifeNestProviders.fromEnvironment(),
        startSignedIn: true,
      ),
    );

class _ConsentStatusRepository extends NextGenRepository {
  _ConsentStatusRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<NextGenHomeSnapshot> fetchHome() async {
    return NextGenHomeSnapshot.demo().copyWith(consentGranted: false);
  }
}
