import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_registry.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/features/admin/screens/admin_economy_screen.dart';
import 'package:lifenest_mobile/features/awareness/ui/awareness_blood_shell.dart';
import 'package:lifenest_mobile/features/auth/auth.dart';
import 'package:lifenest_mobile/features/cart/ui/cart_screen.dart';
import 'package:lifenest_mobile/features/chat/screens/chat_screen.dart';
import 'package:lifenest_mobile/features/consultations/consultations.dart';
import 'package:lifenest_mobile/features/consultations/screens/consultation_room_screen.dart';
import 'package:lifenest_mobile/features/discovery/screens/discovery_highlights_screen.dart';
import 'package:lifenest_mobile/features/discovery/screens/topic_detail_screen.dart';
import 'package:lifenest_mobile/features/feed/ui/for_you_feed_screen.dart';
import 'package:lifenest_mobile/features/feed/ui/following_feed_screen.dart';
import 'package:lifenest_mobile/features/health_ai/health_ai.dart';
import 'package:lifenest_mobile/features/health_vault/health_vault.dart';
import 'package:lifenest_mobile/features/hospitals/screens/facility_profile_screen.dart';
import 'package:lifenest_mobile/features/hospitals/screens/hospital_directory_screen.dart';
import 'package:lifenest_mobile/features/home/ui/home_feed_shell.dart';
import 'package:lifenest_mobile/features/live/screens/anonymous_support_thread_screen.dart';
import 'package:lifenest_mobile/features/live/screens/live_reconnect_screen.dart';
import 'package:lifenest_mobile/features/live/screens/live_room_host_screen.dart';
import 'package:lifenest_mobile/features/live/screens/replay_detail_screen.dart';
import 'package:lifenest_mobile/features/live/screens/support_group_detail_screen.dart';
import 'package:lifenest_mobile/features/live/screens/support_group_live_session_screen.dart';
import 'package:lifenest_mobile/features/creator_studio/screens/creator_content_manager_screen.dart';
import 'package:lifenest_mobile/features/creator_studio/screens/creator_scheduling_screen.dart';
import 'package:lifenest_mobile/features/moderation/screens/moderation_case_detail_screen.dart';
import 'package:lifenest_mobile/features/moderation/screens/moderator_queue_screen.dart';
import 'package:lifenest_mobile/features/moderation/screens/report_content_screen.dart';
import 'package:lifenest_mobile/features/medical/medical.dart';
import 'package:lifenest_mobile/features/notifications/data/notifications_repository.dart';
import 'package:lifenest_mobile/features/notifications/models/lifenest_notification.dart';
import 'package:lifenest_mobile/features/payments/ui/add_money_screen.dart';
import 'package:lifenest_mobile/features/payments/ui/payment_provider_choice_screen.dart';
import 'package:lifenest_mobile/features/payments/ui/payment_status_screen.dart';
import 'package:lifenest_mobile/features/live/screens/request_to_speak_screen.dart';
import 'package:lifenest_mobile/features/profile/ui/profile_setup_screen.dart';
import 'package:lifenest_mobile/features/protected_transactions/protected_transactions.dart';
import 'package:lifenest_mobile/features/search/ui/global_search_shell.dart';
import 'package:lifenest_mobile/features/route_previews/route_previews.dart';
import 'package:lifenest_mobile/features/route_depth/screens/route_depth_screen.dart';
import 'package:lifenest_mobile/features/settings/settings.dart';
import 'package:lifenest_mobile/features/storefronts/screens/order_status_screen.dart';
import 'package:lifenest_mobile/features/storefronts/screens/product_detail_screen.dart';
import 'package:lifenest_mobile/features/verification/screens/verification_screen.dart';
import 'package:lifenest_mobile/features/wallet/screens/appreciation_history_screen.dart';
import 'package:lifenest_mobile/features/wallet/screens/payout_review_status_screen.dart';
import 'package:lifenest_mobile/features/wallet/screens/transaction_detail_screen.dart';
import 'package:lifenest_mobile/features/wave5/ui/healthcare_shells.dart';
import 'package:lifenest_mobile/navigation/app_shell.dart';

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

    expect(summary.totalRoutes, 86);
    expect(summary.scaffoldedRoutes, 78);
    expect(summary.plannedPreviewRoutes, 1);
    expect(summary.reviewGatedPlaceholderRoutes, 7);
    expect(summary.previewRoutes, 8);
    expect(summary.isComplete, isTrue);
    expect(
      summary.splitLabel,
      '78 scaffolded / 1 planned previews / 7 review-gated',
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

  test(
    'healthcare provider marketplace bridge stays out of route registry',
    () {
      final resolution = LifeNestUiRouteRegistry.resolve(
        LifeNestRouteDispatcher.healthcareProviderMarketplacePath,
      );

      expect(resolution.isFallback, isTrue);
      expect(
        resolution.route.screenId,
        LifeNestUiRouteRegistry.fallbackScreenId,
      );
    },
  );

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
              ),
            ),
      ),
    );
    await tester.pumpAndSettle();

    expect(repository.loadedProfessionalIds, ['professional-route-1']);
    expect(find.byType(HealthcareProviderMarketplaceScreen), findsOneWidget);
  });

  test('dispatcher preview decision follows effective route status', () {
    const concretePlannedIds = <String>{
      'S001',
      'S008',
      'S019',
      'S021',
      'S014',
      'S015',
      'S023',
      'S026',
      'S029',
      'S030',
      'S032',
      'S034',
      'S036',
      'S037',
      'S039',
      'S040',
      'S041',
      'S046',
      'S047',
      'S048',
      'S049',
      'S050',
      'S053',
      'S056',
      'S059',
      'S068',
      'S069',
      'S070',
      'S073',
      'S074',
      'S080',
    };
    for (final route in LifeNestUiRouteRegistry.routes) {
      final resolution = LifeNestUiRouteRegistry.resolve(
        LifeNestRouteDispatcher.demoLocationFor(route),
      );
      final shouldPreview =
          route.effectiveStatus != LifeNestUiRouteStatus.scaffolded &&
          !concretePlannedIds.contains(route.screenId);
      final widget = LifeNestRouteDispatcher.buildRoute(resolution);

      expect(
        LifeNestRouteDispatcher.routesToPreview(resolution),
        shouldPreview,
        reason:
            '${route.screenId} ${route.screenName} should route according to '
            'its effective status.',
      );
      expect(
        widget is LifeNestRoutePreviewScreen,
        shouldPreview,
        reason:
            '${route.screenId} ${route.screenName} should ${shouldPreview ? '' : 'not '}'
            'open the route preview surface.',
      );
    }
  });

  testWidgets('launch profile and locked review routes build concrete depth surfaces', (
    tester,
  ) async {
    final expectations = <String, LifeNestRouteDepthMode>{
      '/districts/picker': LifeNestRouteDepthMode.policyReview,
      '/districts/nextgen': LifeNestRouteDepthMode.policyReview,
      '/districts/herbalnest': LifeNestRouteDepthMode.policyReview,
    };

    for (final entry in expectations.entries) {
      final resolution = LifeNestUiRouteRegistry.resolve(entry.key);
      final widget = LifeNestRouteDispatcher.buildRoute(
        resolution,
        routeLocation: entry.key,
      );

      expect(widget, isA<LifeNestRoutedSurfaceFrame>());
      final frame = widget as LifeNestRoutedSurfaceFrame;
      expect(frame.child, isA<LifeNestRouteDepthScreen>());
      final depth = frame.child as LifeNestRouteDepthScreen;
      expect(depth.mode, entry.value);
    }
  });

  test('all effective scaffolded routes build concrete surfaces', () {
    final scaffoldedRoutes = LifeNestUiRouteRegistry.routes
        .where(
          (route) => route.effectiveStatus == LifeNestUiRouteStatus.scaffolded,
        )
        .toList(growable: false);

    expect(scaffoldedRoutes, hasLength(78));

    // These provide their own Scaffold/AppBar, so the dispatcher skips the
    // LifeNestRoutedSurfaceFrame wrap for them (see
    // LifeNestRouteDispatcher._selfScaffoldedScreenIds / buildRoute).
    const selfScaffoldedIds = {
      'S001',
      'S007',
      'S014',
      'S015',
      'S016',
      'S024',
      'S029',
      'S030',
      'S032',
      'S034',
      'S035',
      'S037',
      'S039',
      'S040',
      'S041',
      'S043',
      'S044',
      'S046',
      'S047',
      'S048',
      'S049',
      'S050',
      'S053',
      'S057',
      'S058',
      'S059',
      'S069',
      'S070',
      'S072',
      'S073',
      'S074',
      'S080',
    };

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
        expect(widget, isA<AppShell>());
      } else if (route.screenId ==
          LifeNestUiRouteRegistry.searchOverlayScreenId) {
        expect(widget, isA<GlobalSearchShell>());
      } else if (selfScaffoldedIds.contains(route.screenId)) {
        expect(
          widget,
          isNot(isA<LifeNestRoutedSurfaceFrame>()),
          reason: '${route.screenId} ${route.screenName} should render its '
              'own concrete screen, unwrapped.',
        );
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

  test('stage 5 healthcare routes dispatch to contract-backed surfaces', () {
    final expectations = <String, Type>{
      '/districts/medsphere': Wave5HealthcareShell,
      '/consultations': Wave5HealthcareShell,
      '/professionals/professional-demo': HealthcareProviderMarketplaceScreen,
      '/consultations/book': LiveConsultationBookingScreen,
      '/consultations/consultation-demo': ConsultationRoomScreen,
      '/consultations/consultation-demo/video-lobby': ConsultationRoomScreen,
      '/consultations/consultation-demo/video': ConsultationRoomScreen,
      '/consultations/prescriptions/prescription-demo': Wave5HealthcareShell,
      '/healthcare/facilities': HospitalDirectoryScreen,
      '/support/crisis': ProfessionalReviewTriageScreen,
      '/settings/parent-guardian-consent': GuardianAccessContractShell,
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
      expect(
        frame.route.effectiveStatus,
        LifeNestUiRouteStatus.scaffolded,
        reason: '${entry.key} should not route to the generic review preview.',
      );
    }
  });

  test('all planned and review-gated routes build route previews', () {
    const concretePlannedNames = <String>{
      'Splash / Launch',
      'District Picker',
      'NextGen Home',
      'HerbalNest Home',
      'Healthcare Facility Profile',
      'Moderation Case Detail',
      'Direct Messages',
      'Admin Dashboard',
    };
    const concretePlannedIds = <String>{
      'S001',
      'S008',
      'S019',
      'S021',
      'S023',
      'S026',
      'S030',
      'S032',
      'S036',
      'S068',
    };
    final plannedRoutes = LifeNestUiRouteRegistry.routes
        .where(
          (route) =>
              route.effectiveStatus == LifeNestUiRouteStatus.sourceOnlyPlanned,
        )
        .toList(growable: false);
    final reviewGatedRoutes = LifeNestUiRouteRegistry.routes
        .where(
          (route) =>
              route.effectiveStatus ==
              LifeNestUiRouteStatus.reviewGatedPlaceholder,
        )
        .toList(growable: false);
    final placeholderRoutes = LifeNestUiRouteRegistry.routes
        .where(
          (route) => route.effectiveStatus != LifeNestUiRouteStatus.scaffolded,
        )
        .toList(growable: false);

    expect(plannedRoutes, hasLength(1));
    expect(reviewGatedRoutes, hasLength(7));
    expect(placeholderRoutes, hasLength(8));

    for (final route in placeholderRoutes) {
      final resolution = LifeNestUiRouteRegistry.resolve(
        LifeNestRouteDispatcher.demoLocationFor(route),
      );
      final widget = LifeNestRouteDispatcher.buildRoute(resolution);

      // Self-scaffolded screens (payments/wallet detail screens, Cart,
      // Checkout, Verification, Messages) deliberately render bare -- they
      // provide their own Scaffold/AppBar, so the dispatcher skips the
      // LifeNestRoutedSurfaceFrame wrap for them (see
      // LifeNestRouteDispatcher._selfScaffoldedScreenIds / buildRoute).
      // They're still concrete (not the generic preview), just not
      // frame-wrapped like the others below.
      const selfScaffoldedIds = {'S056', 'S036', 'S068'};
      if (selfScaffoldedIds.contains(route.screenId)) {
        expect(
          widget,
          anyOf(<Matcher>[
            isA<ProductDetailScreen>(),
            isA<CartScreen>(),
            isA<CheckoutScreen>(),
            isA<SupportGroupLiveSessionScreen>(),
            isA<FacilityProfileScreen>(),
          ]),
          reason: '${route.screenId} ${route.screenName} should render its '
              'own concrete screen, unwrapped.',
        );
        continue;
      }

      if (concretePlannedIds.contains(route.screenId) ||
          concretePlannedNames.contains(route.screenName)) {
        expect(widget, isA<LifeNestRoutedSurfaceFrame>());
        final frame = widget as LifeNestRoutedSurfaceFrame;
        expect(
          frame.child,
          anyOf(
            isA<LifeNestAuthFlowScreen>(),
            isA<LifeNestRouteDepthScreen>(),
            isA<LifeNestSettingsScreen>(),
          ),
        );
        continue;
      }

      expect(
        widget,
        isA<LifeNestRoutePreviewScreen>(),
        reason:
            '${route.screenId} ${route.screenName} should stay on the route '
            'preview placeholder until it is fully scaffolded and ungated.',
      );

      if (route.isReviewGated) {
        final previewScreen = widget as LifeNestRoutePreviewScreen;
        expect(previewScreen.resolution.isReviewGated, isTrue);
        expect(previewScreen.resolution.placeholder, isNotNull);
        expect(
          previewScreen.resolution.placeholder!.title,
          '${route.screenName} placeholder',
        );
      }
    }
  });

  test('auth routes build concrete account entry surfaces', () {
    final expectations = <String, LifeNestAuthFlowMode>{
      '/auth/welcome': LifeNestAuthFlowMode.welcome,
      '/auth/sign-in': LifeNestAuthFlowMode.signIn,
      '/auth/create-account': LifeNestAuthFlowMode.createAccount,
      '/auth/verify-contact': LifeNestAuthFlowMode.verifyContact,
      '/auth/password-recovery': LifeNestAuthFlowMode.passwordRecovery,
    };

    for (final entry in expectations.entries) {
      final resolution = LifeNestUiRouteRegistry.resolve(entry.key);
      final widget = LifeNestRouteDispatcher.buildRoute(
        resolution,
        routeLocation: entry.key,
      );

      expect(widget, isA<LifeNestRoutedSurfaceFrame>());
      final frame = widget as LifeNestRoutedSurfaceFrame;
      expect(frame.child, isA<LifeNestAuthFlowScreen>());
      final authScreen = frame.child as LifeNestAuthFlowScreen;
      expect(authScreen.mode, entry.value);
    }
  });

  test('depth routes build concrete discovery wallet and support surfaces', () {
    final expectations = <String, Object>{
      '/content/content-demo': LifeNestRouteDepthMode.discovery,
    };

    for (final entry in expectations.entries) {
      final resolution = LifeNestUiRouteRegistry.resolve(entry.key);
      final widget = LifeNestRouteDispatcher.buildRoute(
        resolution,
        routeLocation: entry.key,
      );

      expect(widget, isA<LifeNestRoutedSurfaceFrame>());
      final frame = widget as LifeNestRoutedSurfaceFrame;
      if (entry.value is LifeNestRouteDepthMode) {
        expect(frame.child, isA<LifeNestRouteDepthScreen>());
        final depthScreen = frame.child as LifeNestRouteDepthScreen;
        expect(depthScreen.mode, entry.value);
      } else {
        expect(frame.child, isA<LifeNestSettingsScreen>());
        final settingsScreen = frame.child as LifeNestSettingsScreen;
        expect(settingsScreen.mode, entry.value);
      }
    }
  });

  test('district detail route renders the district-scoped home feed, frame-wrapped', () {
    // 'vively' has no dedicated static /districts/<name> route (unlike
    // thrivemen/nextgen/medsphere/herbalnest/fitcircle/wellness), so it's the
    // one that actually falls through to the dynamic S023 pattern below.
    final widget = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/districts/vively'),
      routeLocation: '/districts/vively',
    );

    expect(widget, isA<LifeNestRoutedSurfaceFrame>());
    final frame = widget as LifeNestRoutedSurfaceFrame;
    expect(frame.child, isA<HomeFeedShell>());
    final shell = frame.child as HomeFeedShell;
    expect(shell.activeDistrict.id, 'vively');
  });

  test('self-scaffolded routes render their own concrete screens, unwrapped', () {
    // Cart, Checkout, Verification (submit/appeal), and Direct Messages all
    // provide their own Scaffold/AppBar, so the dispatcher deliberately skips
    // the LifeNestRoutedSurfaceFrame wrap for them (see
    // LifeNestRouteDispatcher._selfScaffoldedScreenIds / buildRoute).
    final cart = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/cart'),
      routeLocation: '/cart',
    );
    expect(cart, isA<CartScreen>());

    final checkout = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/checkout'),
      routeLocation: '/checkout',
    );
    expect(checkout, isA<CheckoutScreen>());

    final verificationSubmit = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/verification/submit'),
      routeLocation: '/verification/submit',
    );
    expect(verificationSubmit, isA<VerificationScreen>());

    final verificationAppeal = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/verification/appeals/appeal-demo'),
      routeLocation: '/verification/appeals/appeal-demo',
    );
    expect(verificationAppeal, isA<VerificationScreen>());

    final messages = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/messages'),
      routeLocation: '/messages',
    );
    expect(messages, isA<ChatScreen>());
  });

  test('splash, admin dashboard, request-to-speak, live reconnect, and discovery highlights routes render their own concrete screens, unwrapped', () {
    final splash = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/launch'),
      routeLocation: '/launch',
    );
    expect(splash, isA<Builder>());

    final admin = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/admin'),
      routeLocation: '/admin',
    );
    expect(admin, isA<AdminEconomyScreen>());

    final requestToSpeak = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/live/rooms/room-demo/request-to-speak'),
      routeLocation: '/live/rooms/room-demo/request-to-speak',
    );
    expect(requestToSpeak, isA<RequestToSpeakScreen>());
    expect((requestToSpeak as RequestToSpeakScreen).roomId, 'room-demo');

    final liveReconnect = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/live/reconnect'),
      routeLocation: '/live/reconnect',
    );
    expect(liveReconnect, isA<LiveReconnectScreen>());

    final discoveryHighlights = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/discovery/highlights'),
      routeLocation: '/discovery/highlights',
    );
    expect(discoveryHighlights, isA<DiscoveryHighlightsScreen>());

    final profileSetup = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/profile/setup'),
      routeLocation: '/profile/setup',
    );
    expect(profileSetup, isA<ProfileSetupScreen>());

    final anonymousThread = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/support/threads/thread-demo/anonymous'),
      routeLocation: '/support/threads/thread-demo/anonymous',
    );
    expect(anonymousThread, isA<AnonymousSupportThreadScreen>());
    expect(
      (anonymousThread as AnonymousSupportThreadScreen).threadId,
      'thread-demo',
    );

    final topicDetail = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/topics/topic-demo'),
      routeLocation: '/topics/topic-demo',
    );
    expect(topicDetail, isA<TopicDetailScreen>());
    expect((topicDetail as TopicDetailScreen).topicId, 'topic-demo');
  });

  test('feed tab routes render their own concrete screens, unwrapped', () {
    final forYou = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/feed/for-you'),
      routeLocation: '/feed/for-you',
    );
    expect(forYou, isA<ForYouFeedScreen>());

    final following = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/feed/following'),
      routeLocation: '/feed/following',
    );
    expect(following, isA<FollowingFeedScreen>());
  });

  test('payment and wallet detail routes render their own concrete screens, unwrapped', () {
    final addMoney = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/wallet/add-money'),
      routeLocation: '/wallet/add-money',
    );
    expect(addMoney, isA<AddMoneyScreen>());

    final providerChoice = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/wallet/payments/providers'),
      routeLocation: '/wallet/payments/providers',
    );
    expect(providerChoice, isA<PaymentProviderChoiceScreen>());

    final paymentStatus = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/wallet/payments/status/payment-demo'),
      routeLocation: '/wallet/payments/status/payment-demo',
    );
    expect(paymentStatus, isA<PaymentStatusScreen>());
    expect(
      (paymentStatus as PaymentStatusScreen).paymentReference,
      'payment-demo',
    );

    final transactionDetail = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/wallet/transactions/transaction-demo'),
      routeLocation: '/wallet/transactions/transaction-demo',
    );
    expect(transactionDetail, isA<TransactionDetailScreen>());
    expect(
      (transactionDetail as TransactionDetailScreen).transactionId,
      'transaction-demo',
    );

    final appreciationHistory = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/wallet/tips'),
      routeLocation: '/wallet/tips',
    );
    expect(appreciationHistory, isA<AppreciationHistoryScreen>());

    final payoutReview = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/wallet/payouts/payout-demo/review'),
      routeLocation: '/wallet/payouts/payout-demo/review',
    );
    expect(payoutReview, isA<PayoutReviewStatusScreen>());
    expect((payoutReview as PayoutReviewStatusScreen).payoutId, 'payout-demo');
  });

  test('storefront product and order routes render their own concrete screens, unwrapped', () {
    final productDetail = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/storefronts/products/product-demo'),
      routeLocation: '/storefronts/products/product-demo',
    );
    expect(productDetail, isA<ProductDetailScreen>());
    expect((productDetail as ProductDetailScreen).productId, 'product-demo');

    final orderStatus = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/orders/order-demo/status'),
      routeLocation: '/orders/order-demo/status',
    );
    expect(orderStatus, isA<OrderStatusScreen>());
    expect((orderStatus as OrderStatusScreen).orderId, 'order-demo');
  });

  test('live room host, support group detail, and replay routes render their own concrete screens, unwrapped', () {
    final roomHost = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/live/rooms/room-demo/host'),
      routeLocation: '/live/rooms/room-demo/host',
    );
    expect(roomHost, isA<LiveRoomHostScreen>());
    expect((roomHost as LiveRoomHostScreen).roomId, 'room-demo');

    final groupDetail = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/support/groups/group-demo'),
      routeLocation: '/support/groups/group-demo',
    );
    expect(groupDetail, isA<SupportGroupDetailScreen>());
    expect((groupDetail as SupportGroupDetailScreen).groupId, 'group-demo');

    for (final path in [
      '/replays/replay-demo',
      '/replays/replay-demo/processing',
      '/replays/replay-demo/locked',
    ]) {
      final replay = LifeNestRouteDispatcher.buildRoute(
        LifeNestUiRouteRegistry.resolve(path),
        routeLocation: path,
      );
      expect(replay, isA<ReplayDetailScreen>());
      expect((replay as ReplayDetailScreen).replayId, 'replay-demo');
    }
  });

  test('support live session, moderator queue, and moderation case routes render their own concrete screens, unwrapped', () {
    final liveSession = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/support/groups/group-demo/live'),
      routeLocation: '/support/groups/group-demo/live',
    );
    expect(liveSession, isA<SupportGroupLiveSessionScreen>());
    expect(
      (liveSession as SupportGroupLiveSessionScreen).groupId,
      'group-demo',
    );

    final moderatorQueue = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/support/moderation'),
      routeLocation: '/support/moderation',
    );
    expect(moderatorQueue, isA<ModeratorQueueScreen>());

    final caseDetail = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/moderation/cases/case-demo'),
      routeLocation: '/moderation/cases/case-demo',
    );
    expect(caseDetail, isA<ModerationCaseDetailScreen>());
    expect((caseDetail as ModerationCaseDetailScreen).caseId, 'case-demo');
  });

  test('creator content manager, creator scheduling, and report content routes render their own concrete screens, unwrapped', () {
    final contentManager = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/creator/content'),
      routeLocation: '/creator/content',
    );
    expect(contentManager, isA<CreatorContentManagerScreen>());

    final scheduling = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/creator/scheduling'),
      routeLocation: '/creator/scheduling',
    );
    expect(scheduling, isA<CreatorSchedulingScreen>());

    final report = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/reports/new'),
      routeLocation: '/reports/new?targetId=post-demo&targetType=post',
    );
    expect(report, isA<ReportContentScreen>());
    expect((report as ReportContentScreen).request.targetId, 'post-demo');
    expect(report.request.targetType, 'post');
  });

  test('healthcare facility profile route renders its own concrete screen, unwrapped', () {
    final profile = LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve('/healthcare/facilities/facility-demo'),
      routeLocation: '/healthcare/facilities/facility-demo',
    );
    expect(profile, isA<FacilityProfileScreen>());
    expect((profile as FacilityProfileScreen).facilityId, 'facility-demo');
  });

  test('settings routes build concrete privacy and account surfaces', () {
    final expectations = <String, LifeNestSettingsMode>{
      '/settings': LifeNestSettingsMode.home,
      '/settings/privacy-consent': LifeNestSettingsMode.privacyConsent,
    };

    for (final entry in expectations.entries) {
      final resolution = LifeNestUiRouteRegistry.resolve(entry.key);
      final widget = LifeNestRouteDispatcher.buildRoute(
        resolution,
        routeLocation: entry.key,
      );

      expect(widget, isA<LifeNestRoutedSurfaceFrame>());
      final frame = widget as LifeNestRoutedSurfaceFrame;
      expect(frame.child, isA<LifeNestSettingsScreen>());
      final settingsScreen = frame.child as LifeNestSettingsScreen;
      expect(settingsScreen.mode, entry.value);
    }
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
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );

    expect(find.text('LifeNest Screen Map'), findsOneWidget);
    expect(find.text('86-screen navigable prototype'), findsOneWidget);

    await tester.scrollUntilVisible(walletRouteCard, 400);
    await tester.ensureVisible(walletRouteCard);

    expect(walletRouteCard, findsOneWidget);

    await tester.tap(walletRouteCard);
    await tester.pumpAndSettle();

    // S045 now renders the real WalletScreen (previously the static
    // Wave4CommerceCreatorShell placeholder).
    expect(find.text('Wallet'), findsOneWidget);
    expect(find.text('Recent activity'), findsOneWidget);
  });

  testWidgets('review-gated routes render locked placeholders', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/districts/nextgen',
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );

    expect(find.text('NextGen Home'), findsWidgets);
    expect(find.byType(LifeNestRouteDepthScreen), findsOneWidget);
    final depth = tester.widget<LifeNestRouteDepthScreen>(
      find.byType(LifeNestRouteDepthScreen),
    );
    expect(depth.mode, LifeNestRouteDepthMode.policyReview);
    expect(find.text('Policy review locked surface'), findsOneWidget);
    expect(find.text('Action state'), findsOneWidget);
    expect(find.text('Locked policy review surface'), findsOneWidget);
  });

  testWidgets('all review-gated routes render gate labels and locked copy', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1200, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final reviewGatedRoutes = LifeNestUiRouteRegistry.routes
        .where((route) => route.isReviewGated)
        .toList(growable: false);
    const concreteReviewGatedIds = <String>{
      'S008',
      'S019',
      'S021',
      'S026',
    };
    const concreteReviewGatedModes = <String, LifeNestRouteDepthMode>{
      'S008': LifeNestRouteDepthMode.policyReview,
      'S019': LifeNestRouteDepthMode.policyReview,
      'S021': LifeNestRouteDepthMode.policyReview,
      'S026': LifeNestRouteDepthMode.discovery,
    };
    const selfScaffoldedReviewGatedTypes = <String, Type>{
      'S056': ProductDetailScreen,
      'S036': SupportGroupLiveSessionScreen,
      'S068': FacilityProfileScreen,
    };

    expect(reviewGatedRoutes, hasLength(7));

    for (final route in reviewGatedRoutes) {
      if (selfScaffoldedReviewGatedTypes.containsKey(route.screenId)) {
        // Now self-scaffolded (renders the live-data screen directly, not
        // the generic depth-screen template), so it doesn't fit either the
        // concrete-depth-screen or locked-preview shape this loop checks.
        // Covered directly in the dedicated self-scaffolded tests; just
        // confirm the review gate itself is still intact.
        final resolution = LifeNestUiRouteRegistry.resolve(
          LifeNestRouteDispatcher.demoLocationFor(route),
        );
        final widget = LifeNestRouteDispatcher.buildRoute(
          resolution,
          routeLocation: LifeNestRouteDispatcher.demoLocationFor(route),
        );
        expect(
          widget.runtimeType,
          selfScaffoldedReviewGatedTypes[route.screenId],
        );
        expect(resolution.isReviewGated, isTrue);
        continue;
      }

      await tester.pumpWidget(
        MaterialApp(
          key: ValueKey('review-gated-${route.screenId}'),
          initialRoute: LifeNestRouteDispatcher.demoLocationFor(route),
          onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
        ),
      );

      expect(find.text(route.screenName), findsWidgets);
      final resolution = LifeNestUiRouteRegistry.resolve(
        LifeNestRouteDispatcher.demoLocationFor(route),
      );
      final widget = LifeNestRouteDispatcher.buildRoute(
        resolution,
        routeLocation: LifeNestRouteDispatcher.demoLocationFor(route),
      );

      if (concreteReviewGatedIds.contains(route.screenId)) {
        expect(widget, isA<LifeNestRoutedSurfaceFrame>());
        final frame = widget as LifeNestRoutedSurfaceFrame;
        expect(frame.child, isA<LifeNestRouteDepthScreen>());
        final depth = frame.child as LifeNestRouteDepthScreen;
        expect(depth.mode, concreteReviewGatedModes[route.screenId]);
        expect(resolution.isReviewGated, isTrue);
        continue;
      }

      expect(
        find.byType(LifeNestRoutePreviewScreen),
        findsWidgets,
        reason:
            '${route.screenId} ${route.screenName} should stay on the route preview surface. ',
      );
      expect(resolution.isReviewGated, isTrue);
      expect(resolution.placeholder, isNotNull);
      expect(
        resolution.placeholder!.reviewGates,
        hasLength(route.reviewGates.length),
      );

      for (final gate in route.reviewGates) {
        expect(
          find.text(gate.label),
          findsWidgets,
          reason:
              '${route.screenId} ${route.screenName} should expose '
              '${gate.label} approval evidence.',
        );
      }
    }
  });

  testWidgets('planned routes render complete prototype state matrix', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/districts/picker',
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );

    expect(find.byType(LifeNestRouteDepthScreen), findsOneWidget);
    final depth = tester.widget<LifeNestRouteDepthScreen>(
      find.byType(LifeNestRouteDepthScreen),
    );
    expect(depth.mode, LifeNestRouteDepthMode.policyReview);
    expect(find.text('Policy review locked surface'), findsOneWidget);
    expect(find.text('Locked policy review surface'), findsOneWidget);
  });

  testWidgets(
    'analytics routes use analytics shell instead of commerce shell',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          initialRoute: '/analytics',
          onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
        ),
      );

      expect(find.text('Analytics Overview'), findsOneWidget);
      expect(find.text('Analytics preview'), findsOneWidget);
      expect(find.text('Wave 4 Creator Commerce'), findsNothing);
    },
  );

  testWidgets('standalone ecosystem routes open concrete health surfaces', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        initialRoute: LifeNestRouteDispatcher.healthVaultPath,
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );

    expect(find.byType(HealthVaultShell), findsOneWidget);
    expect(find.text('Health Vault'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('awareness-route'),
        initialRoute: LifeNestRouteDispatcher.awarenessPath,
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(AwarenessBloodShell), findsOneWidget);
    expect(find.text('Community health campaigns'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('provider-marketplace-route'),
        initialRoute: LifeNestRouteDispatcher.healthcareProviderMarketplacePath,
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(HealthcareProviderMarketplaceScreen), findsOneWidget);
    expect(find.text('Healthcare provider profile'), findsOneWidget);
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
                  professionalReviewTriageRepository: repository,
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
            state: NotificationState.unread,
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
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );

    expect(find.text('Notifications Inbox'), findsOneWidget);
    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Wave 4 Creator Commerce'), findsNothing);

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('creator-preview-route'),
        initialRoute: '/creators/creator_demo/preview',
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Creator Profile Preview'), findsOneWidget);
    expect(find.text('Dr. Funke Okafor'), findsOneWidget);
    expect(find.text('Wave 4 Creator Commerce'), findsNothing);

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('creator-studio-route'),
        initialRoute: '/creator/studio',
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Creator Studio'), findsNWidgets(2));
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
