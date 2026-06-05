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
import 'package:lifenest_mobile/features/search/ui/global_search_shell.dart';
import 'package:lifenest_mobile/features/route_previews/route_previews.dart';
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

    expect(summary.totalRoutes, 85);
    expect(summary.scaffoldedRoutes, 27);
    expect(summary.plannedPreviewRoutes, 40);
    expect(summary.reviewGatedPlaceholderRoutes, 18);
    expect(summary.previewRoutes, 58);
    expect(summary.isComplete, isTrue);
    expect(
      summary.splitLabel,
      '27 scaffolded / 40 planned previews / 18 review-gated',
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
    for (final route in LifeNestUiRouteRegistry.routes) {
      final resolution = LifeNestUiRouteRegistry.resolve(
        LifeNestRouteDispatcher.demoLocationFor(route),
      );
      final shouldPreview =
          route.effectiveStatus != LifeNestUiRouteStatus.scaffolded;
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

  test('all effective scaffolded routes build concrete surfaces', () {
    final scaffoldedRoutes = LifeNestUiRouteRegistry.routes
        .where(
          (route) => route.effectiveStatus == LifeNestUiRouteStatus.scaffolded,
        )
        .toList(growable: false);

    expect(scaffoldedRoutes, hasLength(27));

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

  test('all planned and review-gated routes build route previews', () {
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

    expect(plannedRoutes, hasLength(40));
    expect(reviewGatedRoutes, hasLength(18));
    expect(placeholderRoutes, hasLength(58));

    for (final route in placeholderRoutes) {
      final resolution = LifeNestUiRouteRegistry.resolve(
        LifeNestRouteDispatcher.demoLocationFor(route),
      );
      final widget = LifeNestRouteDispatcher.buildRoute(resolution);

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
    expect(find.text('85-screen navigable prototype'), findsOneWidget);

    await tester.scrollUntilVisible(walletRouteCard, 400);
    await tester.ensureVisible(walletRouteCard);

    expect(walletRouteCard, findsOneWidget);

    await tester.tap(walletRouteCard);
    await tester.pumpAndSettle();

    expect(find.text('Wallet Overview'), findsOneWidget);
    expect(find.text('Wave 4 Creator Commerce'), findsOneWidget);
  });

  testWidgets('review-gated routes render locked placeholders', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/crisis',
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );

    expect(find.text('Crisis Support'), findsOneWidget);
    expect(find.text('Review-gated'), findsWidgets);
    expect(find.text('Crisis Support placeholder'), findsOneWidget);
    expect(find.text('Required states'), findsOneWidget);

    await tester.scrollUntilVisible(find.text('Backend hints'), 400);

    expect(find.text('Backend hints'), findsOneWidget);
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

    expect(reviewGatedRoutes, hasLength(18));

    for (final route in reviewGatedRoutes) {
      await tester.pumpWidget(
        MaterialApp(
          key: ValueKey('review-gated-${route.screenId}'),
          initialRoute: LifeNestRouteDispatcher.demoLocationFor(route),
          onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
        ),
      );

      expect(find.text(route.screenName), findsWidgets);
      expect(find.text('Review-gated'), findsWidgets);
      expect(find.text('Review gates'), findsOneWidget);
      expect(find.text('${route.screenName} placeholder'), findsOneWidget);
      expect(find.text('Review decision source'), findsOneWidget);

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
        initialRoute: '/feed/for-you',
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );

    expect(find.text('For You Feed'), findsOneWidget);
    expect(find.text('Source-only planned'), findsWidgets);
    expect(find.text('Required states'), findsOneWidget);
    expect(find.text('Loading for you feed'), findsOneWidget);
    expect(find.text('No for you feed yet'), findsOneWidget);
    expect(find.text('Unable to load for you feed'), findsOneWidget);
    expect(find.text('Offline preview'), findsOneWidget);
    expect(find.text('For You Feed locked'), findsOneWidget);

    await tester.scrollUntilVisible(find.text('Backend hints'), 400);

    expect(find.text('Backend hints'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Route metadata'), 400);
    expect(find.text('Route metadata'), findsOneWidget);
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
