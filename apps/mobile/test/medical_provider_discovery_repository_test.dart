import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/medical/medical.dart';

void main() {
  test(
    'preserves report interpretation route context for provider discovery',
    () {
      final query = MedicalProviderDiscoveryQuery.fromLocation(
        '/medical/search-documents/search?source=report_interpretation'
        '&reportId=report%20one%2F2'
        '&district=Lagos%20Mainland'
        '&lat=6.6018'
        '&lng=3.3515'
        '&radiusKm=12.3457'
        '&type=laboratory'
        '&providerCategory=visiting_nurse'
        '&specialization=elderly_care'
        '&homeVisit=true'
        '&remote=1'
        '&emergency=yes'
        '&sameDay=on'
        '&q=midwife',
      );

      expect(query.source, 'report_interpretation');
      expect(query.reportId, 'report one/2');
      expect(query.district, 'Lagos Mainland');
      expect(query.latitude, 6.6018);
      expect(query.longitude, 3.3515);
      expect(query.radiusKm, 12.3457);
      expect(query.type, isNull);
      expect(query.providerCategory, 'visiting_nurse');
      expect(query.specialization, 'elderly_care');
      expect(query.homeVisit, isTrue);
      expect(query.remote, isTrue);
      expect(query.emergency, isTrue);
      expect(query.sameDay, isTrue);
      expect(query.hasGeoFilter, isTrue);

      expect(query.toApiQueryParameters(), {
        'q': 'midwife',
        'source': 'report_interpretation',
        'reportId': 'report one/2',
        'district': 'Lagos Mainland',
        'lat': 6.6018,
        'lng': 3.3515,
        'radiusKm': 12.3457,
        'providerCategory': 'visiting_nurse',
        'specialization': 'elderly_care',
        'homeVisit': true,
        'remote': true,
        'emergency': true,
        'sameDay': true,
      });
    },
  );

  test(
    'calls approved medical search and exposes display-safe providers',
    () async {
      final apiClient = _FakeApiClient(body: _providerDiscoveryResponse());
      final repository = MedicalProviderDiscoveryRepository(apiClient);

      final result = await repository.searchApprovedProviders(
        MedicalProviderDiscoveryQuery.fromLocation(
          '/medical/search-documents/search?source=report_interpretation'
          '&reportId=report-1'
          '&district=Lagos%20Mainland'
          '&lat=6.6018'
          '&lng=3.3515'
          '&radius=15'
          '&type=professional'
          '&providerCategory=visiting_nurse'
          '&homeVisit=true'
          '&remote=true'
          '&emergency=true'
          '&sameDay=true'
          '&q=midwife',
        ),
      );

      expect(
        apiClient.lastPath,
        LifeNestApiEndpoints.medicalSearchApprovedDocuments,
      );
      expect(apiClient.lastQueryParameters, {
        'q': 'midwife',
        'source': 'report_interpretation',
        'reportId': 'report-1',
        'district': 'Lagos Mainland',
        'type': 'professional',
        'lat': 6.6018,
        'lng': 3.3515,
        'radiusKm': 15.0,
        'providerCategory': 'visiting_nurse',
        'homeVisit': true,
        'remote': true,
        'emergency': true,
        'sameDay': true,
      });
      expect(
        result.providerDiscovery.safetyCopy,
        contains('does not diagnose'),
      );
      expect(result.providerDiscovery.queryContext.reportId, 'report-1');
      expect(result.providerDiscovery.queryContext.radiusKm, 15);

      expect(result.approvedProviders.map((provider) => provider.id), <String>[
        'medical:professional:dr-1',
        'medical:hospital:lagoon',
      ]);
      expect(
        MedicalProviderDiscoveryProviderPolicy.accessibilityLabel(
          result.approvedProviders.first,
        ),
        'Lagos Mainland Midwife, approved visiting nurse for professional review only, 3.2 kilometers away',
      );
      expect(
        MedicalProviderDiscoveryProviderPolicy.priceRangeLabel(
          result.approvedProviders.first,
        ),
        'NGN 12000',
      );
    },
  );
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({required this.body})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? body;
  String? lastPath;
  Map<String, Object?>? lastQueryParameters;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastPath = path;
    lastQueryParameters = queryParameters;
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: body,
      rawBody: '',
    );
  }
}

Map<String, Object?> _providerDiscoveryResponse() {
  return {
    'providerDiscovery': {
      'mode': 'professional_review',
      'allowedTypes': ['professional', 'hospital'],
      'queryContext': {
        'source': 'report_interpretation',
        'reportId': 'report-1',
        'district': 'Lagos Mainland',
        'lat': 6.6018,
        'lng': 3.3515,
        'radiusKm': 15,
      },
      'safetyCopy': medicalProviderDiscoverySafetyCopy,
    },
    'search': {
      'query': 'midwife',
      'filters': {
        'district': 'Lagos Mainland',
        'type': 'professional',
        'approvalStatus': 'approved',
      },
      'ranking': {
        'geo': {
          'origin': {'latitude': 6.6018, 'longitude': 3.3515},
          'radiusKm': 15,
        },
      },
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
          'tags': ['maternal-care'],
          'rankReasons': ['nearby'],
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
  };
}
