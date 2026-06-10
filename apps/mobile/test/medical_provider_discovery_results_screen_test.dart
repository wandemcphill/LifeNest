import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/features/medical/medical.dart';

void main() {
  testWidgets('renders approved provider discovery results with safety copy', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.light(),
        home: MedicalProviderDiscoveryResultsScreen(
          query: MedicalProviderDiscoveryQuery.fromLocation(
            '/medical/search-documents/search?source=report_interpretation'
            '&reportId=report-1'
            '&district=Lagos%20Mainland'
            '&radiusKm=15',
          ),
          repository: _FakeProviderDiscoveryRepository(
            result: _providerDiscoveryResult(),
          ),
        ),
      ),
    );

    expect(find.text('Approved provider discovery'), findsOneWidget);
    expect(find.textContaining('does not diagnose'), findsOneWidget);

    await tester.pumpAndSettle();

    expect(
      find.text('2 approved providers found from the medical directory.'),
      findsOneWidget,
    );
    expect(find.text('Lagos Mainland Midwife'), findsOneWidget);
    expect(find.text('Lagoon Review Hospital'), findsOneWidget);
    expect(
      find.text('Approved visiting nurse • Lagos Mainland • 3.2 km away'),
      findsOneWidget,
    );
    expect(
      find.text('Approved hospital • Lagos Mainland • 6.2 km away'),
      findsOneWidget,
    );
    expect(find.text('Lagoon Labs'), findsNothing);
    expect(find.text('Pending Professional'), findsNothing);
    expect(find.text('NGN 12000'), findsOneWidget);
    expect(find.text('Home visit'), findsOneWidget);
    expect(find.text('Remote'), findsOneWidget);
    expect(find.text('Emergency callouts'), findsOneWidget);
    expect(find.text('Report context preserved'), findsOneWidget);
  });

  testWidgets('renders connection error with retry affordance', (tester) async {
    final repository = _FakeProviderDiscoveryRepository(
      result: _providerDiscoveryResult(),
      shouldFail: true,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.light(),
        home: MedicalProviderDiscoveryResultsScreen(
          query: const MedicalProviderDiscoveryQuery(query: 'midwife'),
          repository: repository,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Unable to load approved providers'), findsOneWidget);
    expect(find.text('Retry'), findsOneWidget);

    repository.shouldFail = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.text('Lagos Mainland Midwife'), findsOneWidget);
  });
}

class _FakeProviderDiscoveryRepository
    extends MedicalProviderDiscoveryRepository {
  _FakeProviderDiscoveryRepository({
    required this.result,
    this.shouldFail = false,
  }) : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final MedicalProviderDiscoveryResult result;
  bool shouldFail;

  @override
  Future<MedicalProviderDiscoveryResult> searchApprovedProviders(
    MedicalProviderDiscoveryQuery query,
  ) async {
    if (shouldFail) {
      throw StateError('offline');
    }

    return result;
  }
}

MedicalProviderDiscoveryResult _providerDiscoveryResult() {
  return MedicalProviderDiscoveryResult.fromJson({
    'providerDiscovery': {
      'mode': 'professional_review',
      'allowedTypes': ['professional', 'hospital'],
      'queryContext': {
        'source': 'report_interpretation',
        'reportId': 'report-1',
        'district': 'Lagos Mainland',
        'radiusKm': 15,
      },
      'safetyCopy': medicalProviderDiscoverySafetyCopy,
    },
    'search': {
      'query': 'midwife',
      'filters': {'district': 'Lagos Mainland'},
      'ranking': const <String, Object?>{},
      'results': [
        {
          'id': 'medical:professional:dr-1',
          'type': 'professional',
          'title': 'Lagos Mainland Midwife',
          'district': 'Lagos Mainland',
          'verified': true,
          'approved': true,
          'approvalStatus': 'approved',
          'moderationSafe': true,
          'distanceKm': 3.24,
          'score': 0.98,
          'textScore': 0.75,
          'facets': {
            'providerCategories': ['visiting_nurse'],
            'patientGroups': ['elderly_care', 'dementia_support'],
            'homeVisits': true,
            'remoteConsultations': true,
            'emergencyAvailability': true,
            'priceRange': {'min': 12000, 'max': 12000, 'currency': 'NGN'},
          },
        },
        {
          'id': 'medical:hospital:lagoon',
          'type': 'hospital',
          'title': 'Lagoon Review Hospital',
          'district': 'Lagos Mainland',
          'verified': true,
          'approved': true,
          'approvalStatus': 'approved',
          'moderationSafe': true,
          'distanceKm': 6.2,
          'score': 0.91,
          'textScore': 0.7,
        },
        {
          'id': 'medical:laboratory:lagoon-labs',
          'type': 'laboratory',
          'title': 'Lagoon Labs',
          'district': 'Lagos Mainland',
          'verified': true,
          'approved': true,
          'approvalStatus': 'approved',
          'moderationSafe': true,
          'score': 0.8,
          'textScore': 0.4,
        },
        {
          'id': 'medical:professional:pending',
          'type': 'professional',
          'title': 'Pending Professional',
          'district': 'Lagos Mainland',
          'verified': true,
          'approved': false,
          'approvalStatus': 'pending',
          'moderationSafe': true,
          'score': 0.7,
          'textScore': 0.3,
        },
      ],
    },
  });
}
