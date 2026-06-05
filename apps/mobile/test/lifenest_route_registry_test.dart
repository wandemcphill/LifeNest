import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_registry.dart';

void main() {
  test('registry carries the 85-screen LifeNest UI map', () {
    expect(LifeNestUiRouteRegistry.routes, hasLength(85));

    for (var index = 1; index <= 85; index += 1) {
      final screenId = 'S${index.toString().padLeft(3, '0')}';
      expect(
        LifeNestUiRouteRegistry.findByScreenId(screenId),
        isNotNull,
        reason: '$screenId should be registered',
      );
    }
  });

  test('registry carries the current effective route status distribution', () {
    final counts = <LifeNestUiRouteStatus, int>{
      for (final status in LifeNestUiRouteStatus.values) status: 0,
    };

    for (final route in LifeNestUiRouteRegistry.routes) {
      counts.update(route.effectiveStatus, (count) => count + 1);
    }

    expect(LifeNestUiRouteRegistry.routes, hasLength(85));
    expect(counts, <LifeNestUiRouteStatus, int>{
      LifeNestUiRouteStatus.scaffolded: 27,
      LifeNestUiRouteStatus.sourceOnlyPlanned: 40,
      LifeNestUiRouteStatus.reviewGatedPlaceholder: 18,
    });
  });

  test('known routes and deep links resolve to screen metadata', () {
    final search = LifeNestUiRouteRegistry.resolve('/search');
    expect(search.isFallback, isFalse);
    expect(search.route.screenId, 'S010');
    expect(search.route.screenName, 'Global Search');

    final liveRoom = LifeNestUiRouteRegistry.resolve(
      'lifenest://app/live/rooms/room_123',
    );
    expect(liveRoom.isFallback, isFalse);
    expect(liveRoom.route.screenId, 'S028');

    final paymentStatus = LifeNestUiRouteRegistry.resolve(
      'lifenest://app/wallet/payments/status/pay_123',
    );
    expect(paymentStatus.isFallback, isFalse);
    expect(paymentStatus.route.screenId, 'S048');

    final notifications = LifeNestUiRouteRegistry.resolveUri(
      Uri.parse('lifenest://app/notifications?tab=mentions'),
    );
    expect(notifications.isFallback, isFalse);
    expect(notifications.route.screenId, 'S011');
  });

  test('aliases resolve to the same route as canonical paths', () {
    final crisis = LifeNestUiRouteRegistry.resolve('/crisis');
    final canonicalCrisis = LifeNestUiRouteRegistry.resolve('/support/crisis');
    expect(crisis.route.screenId, canonicalCrisis.route.screenId);
    expect(crisis.route.screenId, 'S071');

    final facilityAlias = LifeNestUiRouteRegistry.resolve(
      '/medical/facilities/facility_123',
    );
    final facilityCanonical = LifeNestUiRouteRegistry.resolve(
      '/healthcare/facilities/facility_123',
    );
    expect(facilityAlias.route.screenId, facilityCanonical.route.screenId);
    expect(facilityAlias.route.screenId, 'S068');
  });

  test('review-gated routes resolve with placeholder metadata', () {
    final nextGen = LifeNestUiRouteRegistry.resolve('/districts/nextgen');
    expect(nextGen.isFallback, isFalse);
    expect(nextGen.isReviewGated, isTrue);
    expect(
      nextGen.route.effectiveStatus,
      LifeNestUiRouteStatus.reviewGatedPlaceholder,
    );
    expect(nextGen.placeholder, isNotNull);
    expect(nextGen.placeholder!.title, 'NextGen Home placeholder');
    expect(
      nextGen.placeholder!.reviewGates,
      containsAll(<LifeNestRouteReviewGate>[
        LifeNestRouteReviewGate.nextGen,
        LifeNestRouteReviewGate.parent,
      ]),
    );

    final prescription = LifeNestUiRouteRegistry.resolve(
      '/consultations/prescriptions/rx_123',
    );
    expect(prescription.route.screenId, 'S066');
    expect(
      prescription.placeholder!.reviewGates,
      containsAll(<LifeNestRouteReviewGate>[
        LifeNestRouteReviewGate.clinical,
        LifeNestRouteReviewGate.prescription,
      ]),
    );

    final crisis = LifeNestUiRouteRegistry.resolve('/crisis');
    expect(crisis.route.screenId, 'S071');
    expect(
      crisis.placeholder!.reviewGates,
      contains(LifeNestRouteReviewGate.crisis),
    );
  });

  test('all review-gated routes stay placeholder-only with explicit gates', () {
    final reviewGatedRoutes = LifeNestUiRouteRegistry.routes
        .where((route) => route.isReviewGated)
        .toList(growable: false);

    expect(reviewGatedRoutes, hasLength(18));
    expect(
      reviewGatedRoutes.map((route) => route.screenId),
      containsAll(<String>[
        'S008',
        'S019',
        'S020',
        'S021',
        'S026',
        'S036',
        'S056',
        'S060',
        'S061',
        'S062',
        'S063',
        'S064',
        'S065',
        'S066',
        'S067',
        'S068',
        'S071',
        'S079',
      ]),
    );

    for (final route in reviewGatedRoutes) {
      final resolution = LifeNestUiRouteRegistry.resolve(route.path);
      final placeholder = route.placeholder;

      expect(
        resolution.isFallback,
        isFalse,
        reason: '${route.screenId} ${route.path} should resolve directly.',
      );
      expect(resolution.route.screenId, route.screenId);
      expect(
        route.effectiveStatus,
        LifeNestUiRouteStatus.reviewGatedPlaceholder,
      );
      expect(placeholder, isNotNull);
      expect(placeholder!.title, '${route.screenName} placeholder');
      expect(placeholder.body.trim(), isNotEmpty);
      expect(placeholder.reviewGates, orderedEquals(route.reviewGates));
    }
  });

  test(
    'payment routes expose canonical Korapay, Paystack, and appreciation terms',
    () {
      final providerChoice = LifeNestUiRouteRegistry.resolve(
        '/wallet/payments/providers',
      );
      final providerLabels = providerChoice.route.canonicalTerms
          .map((term) => term.label)
          .toList(growable: false);

      expect(providerLabels, <String>['Korapay', 'Paystack']);

      final liveTips = LifeNestUiRouteRegistry.resolve('/live/rooms/abc/tips');
      final liveTipsLabels = liveTips.route.canonicalTerms
          .map((term) => term.label)
          .toList(growable: false);

      expect(
        liveTipsLabels,
        containsAll(<String>['Appreciation', 'Appreciation setup']),
      );
      expect(liveTipsLabels, containsAll(<String>['Korapay', 'Paystack']));
      expect(liveTipsLabels, hasLength(4));
    },
  );

  test('appreciation canon stays consistent across registered routes', () {
    expect(LifeNestCanonicalTerm.tips.label, 'Appreciation');
    expect(LifeNestCanonicalTerm.tipping.label, 'Appreciation setup');

    final tipsCanonRoutes = LifeNestUiRouteRegistry.routes
        .where(
          (route) => route.canonicalTerms.contains(LifeNestCanonicalTerm.tips),
        )
        .toList(growable: false);
    final tippingCanonRoutes = LifeNestUiRouteRegistry.routes
        .where(
          (route) =>
              route.canonicalTerms.contains(LifeNestCanonicalTerm.tipping),
        )
        .toList(growable: false);
    final explicitlyAppreciationRoutes = LifeNestUiRouteRegistry.routes
        .where(_mentionsAppreciationCompatibility)
        .toList(growable: false);

    expect(
      tipsCanonRoutes.map((route) => route.screenId),
      containsAll(<String>['S025', 'S028', 'S031', 'S039', 'S050', 'S076']),
    );

    for (final route in tippingCanonRoutes) {
      expect(
        route.canonicalTerms,
        contains(LifeNestCanonicalTerm.tips),
        reason:
            '${route.screenId} uses appreciation setup canon and should also expose appreciation.',
      );
    }

    expect(
      explicitlyAppreciationRoutes.map((route) => route.screenId),
      containsAll(<String>['S031', 'S050']),
    );

    for (final route in explicitlyAppreciationRoutes) {
      expect(
        route.canonicalTerms,
        containsAll(<LifeNestCanonicalTerm>[
          LifeNestCanonicalTerm.tips,
          LifeNestCanonicalTerm.tipping,
        ]),
        reason:
            '${route.screenId} mentions appreciation or compatibility paths and should carry both '
            'canonical terms.',
      );
    }
  });

  test('unknown and empty routes resolve to deep-link fallback', () {
    final unknown = LifeNestUiRouteRegistry.resolve('/not-a-real-route');

    expect(unknown.isFallback, isTrue);
    expect(unknown.route.screenId, LifeNestUiRouteRegistry.fallbackScreenId);
    expect(
      unknown.fallback!.reason,
      LifeNestDeepLinkFallbackReason.unknownRoute,
    );
    expect(unknown.fallback!.attemptedLocation, '/not-a-real-route');

    final empty = LifeNestUiRouteRegistry.resolve('  ');
    expect(empty.isFallback, isTrue);
    expect(empty.route.path, LifeNestUiRouteRegistry.fallbackPath);
    expect(
      empty.fallback!.reason,
      LifeNestDeepLinkFallbackReason.emptyLocation,
    );
  });
}

bool _mentionsAppreciationCompatibility(LifeNestUiRoute route) {
  final searchable = '${route.screenName} ${route.path} ${route.sourceArea}'
      .toLowerCase();
  return searchable.contains('appreciation') ||
      searchable.contains('tips') ||
      searchable.contains('tipping');
}
