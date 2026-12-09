import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/medical/medical.dart';

void main() {
  test(
    'loads provider marketplace workspace from medical API resources',
    () async {
      final apiClient = _FakeApiClient(
        getBodies: {
          LifeNestApiEndpoints.medicalProviderTaxonomy: _taxonomyResponse(),
          LifeNestApiEndpoints.medicalProfessionalProfile('professional-1'):
              _profileResponse(),
          LifeNestApiEndpoints.medicalProfessionalAvailability(
            'professional-1',
          ): _availabilityResponse(),
          LifeNestApiEndpoints.medicalProfessionalAvailabilitySlots(
            'professional-1',
          ): _slotsResponse(),
        },
      );
      final repository = HealthcareProviderMarketplaceRepository(apiClient);

      final snapshot = await repository.loadWorkspace(
        'professional-1',
        slotQuery: const HealthcareProviderAvailabilitySlotQuery(
          from: '2026-06-01T00:00:00.000Z',
          to: '2026-06-08T00:00:00.000Z',
          durationMinutes: 30,
          mode: 'video',
          deliveryType: 'remote',
          urgency: 'same_day',
        ),
      );

      expect(apiClient.getPaths, [
        LifeNestApiEndpoints.medicalProviderTaxonomy,
        LifeNestApiEndpoints.medicalProfessionalProfile('professional-1'),
        LifeNestApiEndpoints.medicalProfessionalAvailability('professional-1'),
        LifeNestApiEndpoints.medicalProfessionalAvailabilitySlots(
          'professional-1',
        ),
      ]);
      expect(apiClient.lastQueryParameters, {
        'from': '2026-06-01T00:00:00.000Z',
        'to': '2026-06-08T00:00:00.000Z',
        'durationMinutes': 30,
        'mode': 'video',
        'deliveryType': 'remote',
        'urgency': 'same_day',
      });
      expect(snapshot.taxonomy.providerCategories, contains('visiting_nurse'));
      expect(snapshot.profile.displayName, 'Nurse Ada Home Care');
      expect(snapshot.profile.approvedForDiscovery, isTrue);
      expect(
        snapshot.profile.marketplaceProfile.credentials.single.title,
        'NMCN license',
      );
      expect(
        snapshot.profile.marketplaceProfile.trustBadges.map(
          (badge) => badge.label,
        ),
        ['License verified'],
      );
      expect(snapshot.availabilityWindows.single.sameDay, isTrue);
      expect(snapshot.availabilitySlots.single.windowId, 'window-1');
    },
  );

  test('updates profile with marketplace body fields', () async {
    final apiClient = _FakeApiClient(
      postBodies: {
        LifeNestApiEndpoints.medicalProfessionalProfile('professional-1'):
            _profileResponse(displayName: 'Updated Home Care'),
      },
    );
    final repository = HealthcareProviderMarketplaceRepository(apiClient);

    final profile = await repository.updateProfile(
      'professional-1',
      const HealthcareProviderProfileUpdate(
        displayName: ' Updated Home Care ',
        providerCategories: [' visiting_nurse '],
        yearsOfExperience: 9,
        patientGroups: ['elderly_care'],
        equipment: [
          HealthcareProviderEquipmentFamiliarity(
            tool: 'wheelchairs',
            familiarity: 'certified',
          ),
        ],
        pricing: [
          HealthcareProviderPricingEntry(
            unit: 'hourly',
            amount: 15000,
            currency: 'NGN',
          ),
        ],
        homeVisits: true,
        remoteConsultations: true,
      ),
    );

    expect(
      apiClient.postPaths.single,
      LifeNestApiEndpoints.medicalProfessionalProfile('professional-1'),
    );
    expect(apiClient.lastBody, {
      'displayName': 'Updated Home Care',
      'providerCategories': ['visiting_nurse'],
      'yearsOfExperience': 9,
      'patientGroups': ['elderly_care'],
      'equipment': [
        {'tool': 'wheelchairs', 'familiarity': 'certified'},
      ],
      'pricing': [
        {'unit': 'hourly', 'amount': 15000.0, 'currency': 'NGN'},
      ],
      'homeVisits': true,
      'remoteConsultations': true,
    });
    expect(profile.displayName, 'Updated Home Care');
  });

  test(
    'creates private credential upload intent and checks slot hold readiness',
    () async {
      final apiClient = _FakeApiClient(
        postBodies: {
          LifeNestApiEndpoints.verificationCredentialUploadIntents:
              _credentialUploadIntentResponse(),
          LifeNestApiEndpoints.consultationAvailabilityCheck:
              _slotReadinessResponse(),
          LifeNestApiEndpoints.consultationHolds: _slotHoldResponse(),
        },
      );
      final repository = HealthcareProviderMarketplaceRepository(apiClient);

      final intent = await repository.createCredentialUploadIntent(
        const HealthcareProviderCredentialUploadIntentRequest(
          ownerId: 'provider-1',
          subjectId: 'professional-1',
          credentialType: 'professional_license',
          sha256: 'abc123',
          mimeType: 'application/pdf',
          sizeBytes: 512,
          filename: 'license.pdf',
        ),
      );
      final readiness = await repository.checkSlotHoldReadiness(
        const HealthcareProviderSlotHoldReadinessRequest(
          professionalId: 'professional-1',
          scheduledFor: '2026-06-01T09:00:00.000Z',
          mode: 'video',
          deliveryType: 'remote',
          urgency: 'same_day',
        ),
      );
      final hold = await repository.createSlotHold(
        const HealthcareProviderSlotHoldRequest(
          patientId: 'patient-1',
          professionalId: 'professional-1',
          scheduledFor: '2026-06-01T09:00:00.000Z',
          mode: 'video',
          deliveryType: 'remote',
          urgency: 'same_day',
          idempotencyKey: 'hold-once',
          expiresInMinutes: 10,
        ),
      );

      expect(apiClient.postPaths, [
        LifeNestApiEndpoints.verificationCredentialUploadIntents,
        LifeNestApiEndpoints.consultationAvailabilityCheck,
        LifeNestApiEndpoints.consultationHolds,
      ]);
      expect(intent.document.isPrivate, isTrue);
      expect(intent.upload.allowed, isTrue);
      expect(
        intent.upload.signedUrl['conditions'],
        containsPair('requireSha256Checksum', true),
      );
      expect(readiness.available, isTrue);
      expect(hold.status, 'held');
      expect(hold.idempotencyKey, 'hold-once');
    },
  );

  test('releases a slot hold with the booking failure reason', () async {
    final apiClient = _FakeApiClient(
      postBodies: {
        LifeNestApiEndpoints.consultationHoldRelease('slot-hold-1'): {
          ..._slotHoldResponse(),
          'status': 'released',
        },
      },
    );
    final repository = HealthcareProviderMarketplaceRepository(apiClient);

    final released = await repository.releaseSlotHold(
      ' slot-hold-1 ',
      reason: ' booking_failed ',
    );

    expect(
      apiClient.postPaths.single,
      LifeNestApiEndpoints.consultationHoldRelease('slot-hold-1'),
    );
    expect(apiClient.lastBody, {'reason': 'booking_failed'});
    expect(released.status, 'released');
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBodies = const {}, this.postBodies = const {}})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Map<String, Object?> getBodies;
  final Map<String, Object?> postBodies;
  final getPaths = <String>[];
  final postPaths = <String>[];
  Map<String, Object?>? lastQueryParameters;
  Object? lastBody;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    getPaths.add(path);
    lastQueryParameters = queryParameters;
    return _response(path, getBodies[path]);
  }

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    postPaths.add(path);
    lastBody = body;
    return _response(path, postBodies[path]);
  }

  ApiResponse _response(String path, Object? body) {
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: body,
      rawBody: '',
    );
  }
}

Map<String, Object?> _taxonomyResponse() {
  return {
    'providerCategories': ['visiting_nurse', 'elderly_caregiver'],
    'patientGroups': ['elderly_care', 'dementia_support'],
    'toolsAndEquipment': ['wheelchairs'],
    'equipmentFamiliarityLevels': ['certified'],
    'workPreferences': ['part_time'],
    'shiftPreferences': ['day_shift'],
    'deliveryTypes': ['remote', 'home_visit'],
    'urgencyTypes': ['routine', 'same_day'],
    'pricingUnits': ['hourly'],
    'credentialTypes': ['professional_license'],
    'verificationStates': ['approved'],
    'trustBadgeTypes': ['license_verified'],
  };
}

Map<String, Object?> _profileResponse({
  String displayName = 'Nurse Ada Home Care',
}) {
  return {
    'id': 'professional-1',
    'userId': 'provider-1',
    'displayName': displayName,
    'role': 'visiting_nurse',
    'specialties': ['elderly_care'],
    'languages': ['en', 'yo'],
    'district': 'Lagos Mainland',
    'verificationStatus': 'approved',
    'marketplaceProfile': {
      'providerCategories': ['visiting_nurse'],
      'primaryCategory': 'visiting_nurse',
      'credentials': [
        {
          'id': 'credential-1',
          'credentialType': 'professional_license',
          'title': 'NMCN license',
          'verificationStatus': 'approved',
          'documentIds': ['private-document-id'],
        },
      ],
      'certifications': const [],
      'yearsOfExperience': 8,
      'languages': ['en', 'yo'],
      'patientGroups': ['elderly_care'],
      'equipment': [
        {'tool': 'wheelchairs', 'familiarity': 'certified'},
      ],
      'carePhilosophy': 'Consent-led care with family updates.',
      'pricing': [
        {'unit': 'hourly', 'amount': 12000, 'currency': 'NGN'},
      ],
      'workPreferences': ['part_time'],
      'shiftPreferences': ['day_shift'],
      'serviceRadiusKm': 12,
      'homeVisits': true,
      'remoteConsultations': true,
      'soloTeamPreference': 'either',
      'emergencyAvailability': true,
      'trustBadges': [
        {
          'type': 'license_verified',
          'label': 'License verified',
          'status': 'approved',
          'sourceCredentialIds': ['credential-1'],
        },
        {
          'type': 'background_reviewed',
          'label': 'Background reviewed',
          'status': 'pending',
          'sourceCredentialIds': ['credential-2'],
        },
      ],
      'escrowPreference': 'not_configured',
      'allowUnscheduledBookings': false,
      'serviceOfferings': const [],
      'safetyReview': {
        'moderationSafe': true,
        'reviewRequired': false,
        'reviewGate': 'none',
        'signalCodes': const [],
        'publicGuidance': 'Profile copy is moderation-safe.',
      },
    },
  };
}

List<Map<String, Object?>> _availabilityResponse() {
  return [
    {
      'id': 'window-1',
      'dayOfWeek': 1,
      'startsAt': '09:00',
      'endsAt': '17:00',
      'slotMinutes': 30,
      'timezone': 'Africa/Lagos',
      'modes': ['video'],
      'deliveryTypes': ['remote'],
      'urgencyTypes': ['same_day'],
      'sameDay': true,
      'emergency': false,
      'homeVisit': false,
      'remoteConsultation': true,
    },
  ];
}

List<Map<String, Object?>> _slotsResponse() {
  return [
    {
      'professionalId': 'professional-1',
      'startsAt': '2026-06-01T09:00:00.000Z',
      'endsAt': '2026-06-01T09:30:00.000Z',
      'mode': 'video',
      'deliveryTypes': ['remote'],
      'urgencyTypes': ['same_day'],
      'sameDay': true,
      'emergency': false,
      'homeVisit': false,
      'remoteConsultation': true,
      'timezone': 'Africa/Lagos',
      'windowId': 'window-1',
    },
  ];
}

Map<String, Object?> _credentialUploadIntentResponse() {
  return {
    'document': {
      'id': 'credential-document-1',
      'ownerId': 'provider-1',
      'subjectId': 'professional-1',
      'subjectType': 'professional',
      'credentialType': 'professional_license',
      'objectKey': 'media/private/provider-1/abc123',
      'sha256': 'abc123',
      'mimeType': 'application/pdf',
      'sizeBytes': 512,
      'filename': 'license.pdf',
      'scanStatus': 'required',
      'moderationStatus': 'pending',
      'private': true,
      'createdAt': '2026-05-28T00:00:00.000Z',
    },
    'upload': {
      'provider': 's3',
      'bucket': 'private',
      'objectKey': 'media/private/provider-1/abc123',
      'sha256': 'abc123',
      'mimeType': 'application/pdf',
      'allowed': true,
      'signedUrlTtlSeconds': 900,
      'signedUrl': {
        'status': 'configured',
        'conditions': {'requireSha256Checksum': true},
      },
      'scanStatus': 'required',
      'moderationStatus': 'pending',
    },
    'policy': {
      'provider': 's3',
      'privateBucket': 'private',
      'defaultTtlSeconds': 900,
      'maxTtlSeconds': 900,
      'upload': {'requireSha256Checksum': true},
      'download': {'privateRequiresOwnerAuth': true},
      'signing': {'status': 'configured'},
    },
  };
}

Map<String, Object?> _slotReadinessResponse() {
  return {
    'professionalId': 'professional-1',
    'available': true,
    'startsAt': '2026-06-01T09:00:00.000Z',
    'endsAt': '2026-06-01T09:30:00.000Z',
    'windowId': 'window-1',
  };
}

Map<String, Object?> _slotHoldResponse() {
  return {
    'id': 'slot-hold-1',
    'patientId': 'patient-1',
    'professionalId': 'professional-1',
    'startsAt': '2026-06-01T09:00:00.000Z',
    'endsAt': '2026-06-01T09:30:00.000Z',
    'durationMinutes': 30,
    'mode': 'video',
    'deliveryType': 'remote',
    'urgency': 'same_day',
    'status': 'held',
    'idempotencyKey': 'hold-once',
    'expiresAt': '2026-06-01T08:50:00.000Z',
    'createdAt': '2026-05-28T00:00:00.000Z',
    'updatedAt': '2026-05-28T00:00:00.000Z',
  };
}
