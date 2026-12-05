import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/features/discovery/data/marketplace_discovery_repository.dart';
import 'package:lifenest_mobile/features/search/ui/global_search_shell.dart';

void main() {
  testWidgets('Global Search renders trust-first marketplace cards', (
    tester,
  ) async {
    final repository = _FakeMarketplaceDiscoveryRepository(
      result: _marketplaceResult(),
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: GlobalSearchShell(repository: repository),
      ),
    );

    expect(find.text('Global Search'), findsOneWidget);
    await tester.pumpAndSettle();

    expect(repository.queries, hasLength(1));
    expect(repository.queries.single.verifiedOnly, isTrue);
    expect(repository.queries.single.protectedCheckout, isTrue);
    expect(repository.queries.single.radiusKm, 12);
    expect(find.text('3 trusted marketplace results'), findsOneWidget);
    expect(find.text('Lagos Verified Physiotherapist'), findsOneWidget);
    expect(find.text('Verified provider'), findsOneWidget);
    expect(find.text('Moderation-safe'), findsWidgets);
    expect(find.text('Home visits'), findsWidgets);
    expect(find.text('Remote consult'), findsOneWidget);
    expect(find.text('Available now'), findsWidgets);
    expect(find.text('Night'), findsOneWidget);
    expect(find.text('Day'), findsOneWidget);
    expect(find.text('Emergency'), findsWidgets);
    expect(find.text('4.9'), findsOneWidget);
    expect(find.text('3.2 km'), findsOneWidget);
    expect(find.text('12 km radius'), findsOneWidget);
    expect(find.text('Lagos Thyroid Pharmacy'), findsWidgets);
    expect(find.text('Verified pharmacy'), findsOneWidget);
    expect(find.text('Secure checkout'), findsWidgets);
    expect(find.text('Escrow available'), findsOneWidget);
    expect(find.text('Thyroid Medication Pack'), findsOneWidget);
    expect(find.text('NGN 3200'), findsOneWidget);
    expect(
      find.textContaining('Healthcare results are discovery-only'),
      findsOneWidget,
    );
    expect(find.textContaining('Escrow appears'), findsNothing);

    final providerCard = repository.result.results.first;
    expect(providerCard.availability.responseSpeed, 'fast');
    expect(providerCard.availability.freshness, 'updated_today');
    expect(
      providerCard.rankReasons,
      containsAll(['text match', 'high trust score']),
    );
  });

  testWidgets('Global Search submits text and filter query mutations', (
    tester,
  ) async {
    final repository = _FakeMarketplaceDiscoveryRepository(
      result: _marketplaceResult(),
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: GlobalSearchShell(repository: repository),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const ValueKey('global-search-input')),
      'night nurse',
    );
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();

    expect(repository.queries.last.query, 'night nurse');
    expect(repository.queries.last.verifiedOnly, isTrue);
    expect(repository.queries.last.protectedCheckout, isTrue);
    expect(repository.queries.last.radiusKm, 12);

    await _tapFilter(tester, 'pharmacy');
    expect(repository.queries.last.query, 'night nurse');
    expect(repository.queries.last.providerCategory, 'pharmacy');

    await _tapFilter(tester, 'emergency');
    expect(repository.queries.last.emergencyProviders, isTrue);

    await _tapFilter(tester, 'home-visits');
    expect(repository.queries.last.homeVisits, isTrue);

    await _tapFilter(tester, 'remote');
    expect(repository.queries.last.remoteConsultations, isTrue);

    await _tapFilter(tester, 'escrow');
    expect(repository.queries.last.escrowAvailable, isTrue);

    await _tapFilter(tester, 'verified');
    expect(repository.queries.last.verifiedOnly, isNull);
    expect(repository.queries.last.providerCategory, 'pharmacy');
    expect(repository.queries.last.escrowAvailable, isTrue);
    expect(repository.queries.last.emergencyProviders, isTrue);
    expect(repository.queries.last.homeVisits, isTrue);
    expect(repository.queries.last.remoteConsultations, isTrue);

    await _tapFilter(tester, 'secure-checkout');
    expect(repository.queries.last.protectedCheckout, isNull);

    await _tapFilter(tester, 'nearby');
    expect(repository.queries.last.radiusKm, isNull);
    expect(repository.queries.last.latitude, isNull);
    expect(repository.queries.last.longitude, isNull);
    expect(repository.queries.last.district, isNull);
  });

  testWidgets('Global Search applies advanced mobile filters', (tester) async {
    final repository = _FakeMarketplaceDiscoveryRepository(
      result: _marketplaceResult(),
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: GlobalSearchShell(
          repository: repository,
          initialQuery: const MarketplaceDiscoveryQuery(
            query: 'care team',
            district: 'lagos-mainland',
            remoteConsultations: true,
            limit: 12,
            offset: 20,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(
      find.byKey(const ValueKey('global-search-advanced-filters')),
    );
    await tester.pumpAndSettle();

    expect(
      find.byKey(
        const ValueKey('global-search-filter-provider-healthcare_worker'),
      ),
      findsOneWidget,
    );
    expect(
      find.byKey(const ValueKey('global-search-filter-provider-pharmacy')),
      findsOneWidget,
    );
    expect(
      find.byKey(
        const ValueKey('global-search-filter-provider-healthcare_service'),
      ),
      findsOneWidget,
    );
    expect(
      find.byKey(
        const ValueKey('global-search-filter-provider-wellness_provider'),
      ),
      findsOneWidget,
    );
    expect(
      find.byKey(const ValueKey('global-search-filter-day-night-night')),
      findsOneWidget,
    );

    await _enterAdvancedText(tester, 'global-search-filter-min-price', '1500');
    await _enterAdvancedText(tester, 'global-search-filter-max-price', '4500');
    await _enterAdvancedText(
      tester,
      'global-search-filter-distance-input',
      '18',
    );
    await _enterAdvancedText(
      tester,
      'global-search-filter-availability',
      'tonight',
    );
    await _enterAdvancedText(
      tester,
      'global-search-filter-specializations',
      'nurse, physiotherapist',
    );
    await _enterAdvancedText(
      tester,
      'global-search-filter-languages',
      'yoruba, english',
    );
    await _enterAdvancedText(
      tester,
      'global-search-filter-qualifications',
      'licensed, background checked',
    );
    await _tapAdvanced(
      tester,
      'global-search-filter-provider-healthcare_worker',
    );
    await _tapAdvanced(tester, 'global-search-filter-provider-pharmacy');
    await _tapAdvanced(tester, 'global-search-filter-day-night-night');
    await _tapAdvanced(tester, 'global-search-filter-solo-team-team');
    await _tapAdvanced(tester, 'global-search-filter-verified-only');
    await _tapAdvanced(tester, 'global-search-filter-escrow-available');
    await _tapAdvanced(tester, 'global-search-filter-protected-checkout');
    await _tapAdvanced(tester, 'global-search-filter-emergency-providers');
    await _tapAdvanced(tester, 'global-search-filter-home-visits');

    await tester.ensureVisible(find.text('Apply'));
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();

    final query = repository.queries.last;
    expect(query.query, 'care team');
    expect(query.district, 'lagos-mainland');
    expect(query.providerCategory, 'pharmacy');
    expect(query.minPrice, 1500);
    expect(query.maxPrice, 4500);
    expect(query.radiusKm, 18);
    expect(query.availability, 'tonight');
    expect(query.specializations, ['nurse', 'physiotherapist']);
    expect(query.languages, ['yoruba', 'english']);
    expect(query.qualifications, ['licensed', 'background checked']);
    expect(query.dayNightAvailability, 'night');
    expect(query.soloTeamPreference, 'team');
    expect(query.verifiedOnly, isTrue);
    expect(query.escrowAvailable, isTrue);
    expect(query.protectedCheckout, isTrue);
    expect(query.emergencyProviders, isTrue);
    expect(query.homeVisits, isTrue);
    expect(query.remoteConsultations, isTrue);
    expect(query.offset, 20);
  });

  testWidgets('Global Search result cards dispatch route targets', (
    tester,
  ) async {
    final repository = _FakeMarketplaceDiscoveryRepository(
      result: _marketplaceResult(),
    );
    final openedRoutes = <String?>[];

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: GlobalSearchShell(repository: repository),
        onGenerateRoute: (settings) {
          openedRoutes.add(settings.name);
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => Scaffold(body: Text('Opened ${settings.name}')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    final routeTargets = <String, String>{
      'medical:professional:pt-1':
          '/medical/provider-marketplace?professionalId=pt-1',
      'storefront:pharmacy-1': '/storefronts/pharmacy-1',
      'storefront:pharmacy-1:product:thyroid-pack':
          '/storefronts/products/thyroid-pack',
    };

    for (final entry in routeTargets.entries) {
      final card = find.byKey(ValueKey('global-search-result-${entry.key}'));
      await tester.ensureVisible(card);
      await tester.tap(card);
      await tester.pumpAndSettle();

      expect(openedRoutes, contains(entry.value));
      expect(find.text('Opened ${entry.value}'), findsOneWidget);

      Navigator.of(tester.element(find.text('Opened ${entry.value}'))).pop();
      await tester.pumpAndSettle();
    }
  });

  testWidgets('Global Search cards and advanced filters fit 360px viewport', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final repository = _FakeMarketplaceDiscoveryRepository(
      result: _marketplaceResult(),
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: GlobalSearchShell(repository: repository),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('Lagos Verified Physiotherapist'), findsOneWidget);
    expect(find.text('NGN 3200'), findsOneWidget);

    await tester.tap(
      find.byKey(const ValueKey('global-search-advanced-filters')),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.text('Advanced filters'), findsOneWidget);
    expect(
      find.byKey(
        const ValueKey('global-search-filter-provider-healthcare_worker'),
      ),
      findsOneWidget,
    );

    await tester.ensureVisible(
      find.byKey(const ValueKey('global-search-apply-advanced-filters')),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });

  testWidgets('Global Search renders specific empty states', (tester) async {
    final cases = <({MarketplaceDiscoveryQuery query, String title})>[
      (
        query: const MarketplaceDiscoveryQuery(
          query: 'escrow',
          escrowAvailable: true,
        ),
        title: 'No escrow-backed results',
      ),
      (
        query: const MarketplaceDiscoveryQuery(
          query: 'verified',
          verifiedOnly: true,
        ),
        title: 'No verified results',
      ),
      (
        query: const MarketplaceDiscoveryQuery(query: 'nearby', radiusKm: 4),
        title: 'No nearby results',
      ),
      (
        query: const MarketplaceDiscoveryQuery(
          query: 'emergency',
          emergencyProviders: true,
        ),
        title: 'No emergency results',
      ),
    ];

    for (final testCase in cases) {
      final repository = _FakeMarketplaceDiscoveryRepository(
        result: _emptyMarketplaceResult(),
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.build(),
          home: GlobalSearchShell(
            repository: repository,
            initialQuery: testCase.query,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text(testCase.title), findsOneWidget);
    }
  });

  testWidgets('Global Search fails closed without repository', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: const GlobalSearchShell(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Trust-first marketplace discovery'), findsOneWidget);
    expect(find.text('Search unavailable'), findsOneWidget);
    expect(
      find.textContaining('Fake provider cards stay off this path'),
      findsOneWidget,
    );
    expect(find.text('Escrow-enabled pharmacy'), findsNothing);
    expect(find.text('Dementia caregiver tonight'), findsNothing);
  });

  testWidgets('Global Search renders retryable marketplace error', (
    tester,
  ) async {
    final repository = _FakeMarketplaceDiscoveryRepository(
      result: _marketplaceResult(),
      shouldFail: true,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: GlobalSearchShell(repository: repository),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Unable to load marketplace discovery'), findsOneWidget);
    expect(find.text('Retry'), findsOneWidget);
    expect(repository.queries, hasLength(1));

    await _tapFilter(tester, 'home-visits');
    expect(repository.queries, hasLength(2));
    expect(repository.queries.last.homeVisits, isTrue);
    expect(find.text('Unable to load marketplace discovery'), findsOneWidget);

    repository.shouldFail = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(repository.queries, hasLength(3));
    expect(repository.queries.last.homeVisits, isTrue);
    expect(find.text('Lagos Verified Physiotherapist'), findsOneWidget);
  });

  test('MarketplaceDiscoveryResponse parses escrow and pagination signals', () {
    final result = _marketplaceResult(hasMore: true, nextOffset: 12, total: 18);

    expect(result.pagination.limit, 12);
    expect(result.pagination.offset, 0);
    expect(result.pagination.total, 18);
    expect(result.pagination.hasMore, isTrue);
    expect(result.pagination.nextOffset, 12);

    final provider = result.results.first;
    expect(provider.availability.availableNow, isTrue);
    expect(provider.availability.dayNight, 'night');
    expect(provider.availability.responseSpeed, 'fast');
    expect(provider.availability.freshness, 'updated_today');
    expect(provider.healthcare.serviceRadiusKm, 12);
    expect(
      provider.rankReasons,
      containsAll(['text match', 'high trust score']),
    );

    final pharmacy = result.results[1];
    expect(pharmacy.trust.escrowAvailable, isTrue);
    expect(pharmacy.commerce.escrowAvailable, isTrue);
    expect(pharmacy.routeTarget, '/storefronts/pharmacy-1');

    final product = result.results[2];
    expect(product.commerce.price, 3200);
    expect(product.routeTarget, '/storefronts/products/thyroid-pack');
  });

  test(
    'MarketplaceDiscoveryQuery serializes advanced filters and load-more offset',
    () {
      const query = MarketplaceDiscoveryQuery(
        query: 'visiting nurse nearby',
        district: 'lagos-mainland',
        verifiedOnly: true,
        emergencyProviders: true,
        homeVisits: true,
        remoteConsultations: false,
        specializations: ['nurse'],
        languages: ['yoruba'],
        qualifications: ['licensed'],
        minPrice: 1000,
        maxPrice: 5000,
        latitude: 6.5244,
        longitude: 3.3792,
        radiusKm: 12,
        availability: 'tonight',
        dayNightAvailability: 'night',
        soloTeamPreference: 'team',
        limit: 12,
        offset: 24,
      );

      expect(query.toApiQueryParameters(), {
        'q': 'visiting nurse nearby',
        'district': 'lagos-mainland',
        'lat': 6.5244,
        'lng': 3.3792,
        'radiusKm': 12.0,
        'minPrice': 1000.0,
        'maxPrice': 5000.0,
        'verifiedOnly': true,
        'emergencyProviders': true,
        'homeVisits': true,
        'remoteConsultations': false,
        'specializations': 'nurse',
        'languages': 'yoruba',
        'qualifications': 'licensed',
        'availability': 'tonight',
        'dayNightAvailability': 'night',
        'soloTeamPreference': 'team',
        'limit': 12,
        'offset': 24,
      });
    },
  );
}

Future<void> _tapFilter(WidgetTester tester, String key) async {
  final finder = find.byKey(ValueKey('global-search-filter-$key'));
  await tester.ensureVisible(finder);
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

Future<void> _tapAdvanced(WidgetTester tester, String key) async {
  final switchTitle = _advancedSwitchTitle(key);
  if (switchTitle != null) {
    final switchTiles = find.widgetWithText(
      SwitchListTile,
      switchTitle,
      skipOffstage: false,
    );
    if (switchTiles.evaluate().isNotEmpty) {
      final tile = tester.widget<SwitchListTile>(switchTiles.first);
      tile.onChanged?.call(!tile.value);
      await tester.pumpAndSettle();
      return;
    }
  }

  final baseFinder = find.byKey(ValueKey(key), skipOffstage: false);
  final finder = baseFinder.first;

  final widget = tester.widget(finder);
  if (widget is SwitchListTile) {
    widget.onChanged?.call(!widget.value);
    await tester.pumpAndSettle();
    return;
  }
  final ancestorSwitchTiles = find.ancestor(
    of: finder,
    matching: find.byType(SwitchListTile),
  );
  if (ancestorSwitchTiles.evaluate().isNotEmpty) {
    final tile = tester.widget<SwitchListTile>(ancestorSwitchTiles.first);
    tile.onChanged?.call(!tile.value);
    await tester.pumpAndSettle();
    return;
  }
  final switchTiles = find.descendant(
    of: finder,
    matching: find.byType(SwitchListTile),
  );
  if (switchTiles.evaluate().isNotEmpty) {
    final tile = tester.widget<SwitchListTile>(switchTiles.first);
    tile.onChanged?.call(!tile.value);
    await tester.pumpAndSettle();
    return;
  }

  if (widget is ChoiceChip) {
    widget.onSelected?.call(true);
    await tester.pumpAndSettle();
    return;
  }

  await tester.ensureVisible(finder);
  await tester.tap(finder, warnIfMissed: false);
  await tester.pumpAndSettle();
}

String? _advancedSwitchTitle(String key) {
  return switch (key) {
    'global-search-filter-distance-enabled' => 'Nearby radius',
    'global-search-filter-verified-only' => 'Verified only',
    'global-search-filter-escrow-available' => 'Escrow',
    'global-search-filter-protected-checkout' => 'Protected checkout',
    'global-search-filter-emergency-providers' => 'Emergency',
    'global-search-filter-home-visits' => 'Home visits',
    'global-search-filter-remote-consultations' => 'Remote',
    _ => null,
  };
}

Future<void> _enterAdvancedText(
  WidgetTester tester,
  String key,
  String value,
) async {
  final finder = find.byKey(ValueKey(key), skipOffstage: false).first;
  final field = tester.widget<TextField>(finder);
  field.controller?.text = value;
  field.onChanged?.call(value);
  await tester.pumpAndSettle();
}

class _FakeMarketplaceDiscoveryRepository
    extends MarketplaceDiscoveryRepository {
  _FakeMarketplaceDiscoveryRepository({
    required this.result,
    this.shouldFail = false,
  }) : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final MarketplaceDiscoveryResponse result;
  bool shouldFail;
  final List<MarketplaceDiscoveryQuery> queries = <MarketplaceDiscoveryQuery>[];

  @override
  Future<MarketplaceDiscoveryResponse> search(
    MarketplaceDiscoveryQuery query,
  ) async {
    queries.add(query);
    await Future<void>.delayed(Duration.zero);
    if (shouldFail) {
      throw StateError('offline');
    }

    return result;
  }
}

MarketplaceDiscoveryResponse _marketplaceResult({
  bool hasMore = false,
  int? nextOffset,
  int total = 3,
}) {
  return MarketplaceDiscoveryResponse.fromJson({
    'query': 'verified healthcare nearby',
    'filters': {
      'query': 'verified healthcare nearby',
      'verifiedOnly': true,
      'protectedCheckout': true,
      'specializations': ['physiotherapist'],
      'languages': ['yoruba'],
      'qualifications': ['licensed'],
      'limit': 12,
    },
    'rankingVersion': 'discovery-core-v1',
    'generatedAt': '2026-05-28T00:00:00.000Z',
    'safetyCopy':
        'Discovery shows approved, verified, moderation-safe marketplace records. Healthcare results are discovery-only and do not diagnose, prescribe, or decide urgency.',
    'analytics': {
      'accepted': 2,
      'events': [
        {'id': 'analytics-1', 'eventName': 'discovery_marketplace_searched'},
        {'id': 'analytics-2', 'eventName': 'discovery_trust_filter_used'},
      ],
    },
    'rails': [
      {
        'id': 'trusted_providers',
        'title': 'Trusted providers',
        'items': const <Map<String, Object?>>[],
      },
      {
        'id': 'verified_pharmacies',
        'title': 'Verified pharmacies',
        'items': const <Map<String, Object?>>[],
      },
    ],
    'pagination': {
      'limit': 12,
      'offset': 0,
      'total': total,
      'hasMore': hasMore,
      'nextOffset': nextOffset,
    },
    'results': [
      {
        'id': 'medical:professional:pt-1',
        'kind': 'healthcare_worker',
        'title': 'Lagos Verified Physiotherapist',
        'subtitle': 'Approved healthcare worker',
        'category': 'healthcare_worker',
        'providerCategory': 'physiotherapist',
        'district': 'lagos-mainland',
        'distanceKm': 3.2,
        'rating': 4.9,
        'score': 92.0,
        'rankReasons': ['text match', 'high trust score'],
        'routeTarget': '/medical/provider-marketplace?professionalId=pt-1',
        'trust': {
          'verified': true,
          'verifiedProvider': true,
          'verifiedPharmacy': false,
          'moderationSafe': true,
          'approved': true,
          'escrowAvailable': false,
          'protectedCheckoutAvailable': false,
          'trustScore': 88,
          'safetyHistory': 'clear',
          'badges': [
            {
              'id': 'verified_provider',
              'label': 'Verified provider',
              'tone': 'trust',
            },
            {
              'id': 'moderation_safe',
              'label': 'Moderation-safe',
              'tone': 'safety',
            },
          ],
        },
        'availability': {
          'availableNow': true,
          'emergencyAvailable': true,
          'homeVisits': true,
          'remoteConsultations': true,
          'dayNight': 'night',
          'responseSpeed': 'fast',
          'freshness': 'updated_today',
        },
        'commerce': {
          'escrowAvailable': false,
          'protectedCheckoutAvailable': false,
          'stockStatus': 'not_applicable',
        },
        'healthcare': {
          'specializations': ['physiotherapist'],
          'languages': ['yoruba'],
          'qualifications': ['licensed'],
          'yearsExperience': 8,
          'completedVisits': 42,
          'serviceRadiusKm': 12,
        },
        'tags': ['physiotherapist', 'home_visit', 'remote'],
        'source': 'search',
      },
      {
        'id': 'storefront:pharmacy-1',
        'kind': 'pharmacy',
        'title': 'Lagos Thyroid Pharmacy',
        'subtitle': 'Verified pharmacy discovery result',
        'category': 'pharmacy',
        'providerCategory': 'pharmacy',
        'rating': 4.8,
        'score': 90.0,
        'rankReasons': ['verified storefront', 'secure checkout'],
        'routeTarget': '/storefronts/pharmacy-1',
        'trust': {
          'verified': true,
          'verifiedProvider': false,
          'verifiedPharmacy': true,
          'moderationSafe': true,
          'approved': true,
          'escrowAvailable': true,
          'protectedCheckoutAvailable': true,
          'trustScore': 86,
          'safetyHistory': 'clear',
          'badges': [
            {
              'id': 'verified_pharmacy',
              'label': 'Verified pharmacy',
              'tone': 'trust',
            },
            {
              'id': 'secure_checkout',
              'label': 'Secure checkout',
              'tone': 'commerce',
            },
            {
              'id': 'escrow_available',
              'label': 'Escrow available',
              'tone': 'commerce',
            },
          ],
        },
        'availability': {
          'availableNow': true,
          'emergencyAvailable': false,
          'homeVisits': false,
          'remoteConsultations': false,
          'dayNight': 'day',
        },
        'commerce': {
          'escrowAvailable': true,
          'protectedCheckoutAvailable': true,
          'checkoutCopy': 'Secure checkout uses LifeNest storefront orders.',
          'stockStatus': 'available',
        },
        'healthcare': {
          'specializations': ['pharmacy'],
          'languages': const <String>[],
          'qualifications': ['verified storefront'],
        },
        'tags': ['pharmacy', 'storefront'],
        'source': 'storefronts',
      },
      {
        'id': 'storefront:pharmacy-1:product:thyroid-pack',
        'kind': 'product',
        'title': 'Thyroid Medication Pack',
        'subtitle': 'Lagos Thyroid Pharmacy',
        'category': 'product',
        'providerCategory': 'pharmacy',
        'score': 84.0,
        'rankReasons': ['approved for sale', 'secure checkout'],
        'routeTarget': '/storefronts/products/thyroid-pack',
        'trust': {
          'verified': true,
          'verifiedProvider': false,
          'verifiedPharmacy': false,
          'moderationSafe': true,
          'approved': true,
          'escrowAvailable': false,
          'protectedCheckoutAvailable': true,
          'trustScore': 82,
          'safetyHistory': 'clear',
          'badges': [
            {
              'id': 'secure_checkout',
              'label': 'Secure checkout',
              'tone': 'commerce',
            },
          ],
        },
        'availability': {
          'availableNow': true,
          'emergencyAvailable': false,
          'homeVisits': false,
          'remoteConsultations': false,
          'dayNight': 'unknown',
        },
        'commerce': {
          'price': 3200,
          'currency': 'NGN',
          'escrowAvailable': false,
          'protectedCheckoutAvailable': true,
          'checkoutCopy': 'Secure checkout uses LifeNest storefront orders.',
          'stockStatus': 'available',
        },
        'healthcare': {
          'specializations': ['pharmacy'],
          'languages': const <String>[],
          'qualifications': ['nafdac review required'],
        },
        'tags': ['product', 'pharmacy'],
        'source': 'storefronts',
      },
    ],
  });
}

MarketplaceDiscoveryResponse _emptyMarketplaceResult() {
  return MarketplaceDiscoveryResponse.fromJson({
    'query': 'empty',
    'filters': {'query': 'empty', 'limit': 12, 'offset': 0},
    'rankingVersion': 'discovery-core-v1',
    'generatedAt': '2026-05-28T00:00:00.000Z',
    'safetyCopy':
        'Discovery shows approved, verified, moderation-safe marketplace records.',
    'analytics': {'accepted': 0, 'events': const <Map<String, Object?>>[]},
    'rails': const <Map<String, Object?>>[],
    'pagination': {
      'limit': 12,
      'offset': 0,
      'total': 0,
      'hasMore': false,
      'nextOffset': null,
    },
    'results': const <Map<String, Object?>>[],
  });
}
