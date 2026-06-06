import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';

/// Repository for the MedSphere healthcare professionals district home.
///
/// The mobile backend endpoint is not wired yet, so the repository attempts a
/// live read, then cached content, then a bundled non-diagnostic seed. This
/// keeps the district useful and honest without touching shared API contracts.
class MedSphereRepository {
  static const String homePath = '/districts/medsphere/home';

  final ApiClient _apiClient;
  final MedSphereHomeCache _cache;

  MedSphereRepository(this._apiClient, {MedSphereHomeCache? cache})
    : _cache = cache ?? MedSphereHomeCache();

  Future<MedSphereHomeSnapshot> fetchHome() async {
    final response = await _apiClient.get(homePath);
    return MedSphereHomeSnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<MedSphereHomeSnapshot> fetchHomeWithFallback({
    MedSphereHomeSnapshot? fallback,
  }) async {
    try {
      final snapshot = await fetchHome();
      _cache.write(snapshot);
      return snapshot;
    } catch (_) {
      final cached = _cache.read();
      if (cached != null) {
        return cached.asCached(reason: 'repository_unavailable');
      }
      return (fallback ?? MedSphereHomeSnapshot.demo()).asOfflineFallback(
        reason: 'repository_unavailable',
      );
    }
  }
}

class MedSphereHomeCache {
  MedSphereHomeSnapshot? _snapshot;

  MedSphereHomeSnapshot? read() {
    final snapshot = _snapshot;
    return snapshot?.asCached();
  }

  void write(MedSphereHomeSnapshot snapshot) {
    _snapshot = snapshot.asLive();
  }

  void clear() {
    _snapshot = null;
  }
}

enum MedSphereDataReliability { live, cached, offlineFallback }

class MedSphereHomeSnapshot {
  final String generatedAt;
  final MedSphereCareFocus focus;
  final List<MedSphereService> services;
  final List<MedSphereSpecialist> specialists;
  final List<MedSphereFacility> facilities;
  final MedSphereSafetyNote safety;
  final MedSphereDataReliability reliability;
  final String? fallbackReason;

  const MedSphereHomeSnapshot({
    required this.generatedAt,
    required this.focus,
    required this.services,
    required this.specialists,
    required this.facilities,
    required this.safety,
    this.reliability = MedSphereDataReliability.live,
    this.fallbackReason,
  });

  factory MedSphereHomeSnapshot.fromJson(Map<String, Object?> json) {
    return MedSphereHomeSnapshot(
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      focus: MedSphereCareFocus.fromJson(ApiJson.map(json['focus'])),
      services: ApiJson.mapList(
        json['services'],
      ).map(MedSphereService.fromJson).toList(growable: false),
      specialists: ApiJson.mapList(
        json['specialists'],
      ).map(MedSphereSpecialist.fromJson).toList(growable: false),
      facilities: ApiJson.mapList(
        json['facilities'],
      ).map(MedSphereFacility.fromJson).toList(growable: false),
      safety: MedSphereSafetyNote.fromJson(ApiJson.map(json['safety'])),
    );
  }

  factory MedSphereHomeSnapshot.demo() {
    return const MedSphereHomeSnapshot(
      generatedAt: '2026-06-06T00:00:00.000Z',
      focus: MedSphereCareFocus(
        focusId: 'care-organized',
        focusLabel: 'Care coordination',
        title: 'Your care, organized',
        summary:
            'Find verified healthcare professionals, facility options, tests, '
            'and pharmacy support in one non-diagnostic care planning view.',
        nextStep: 'Book / join consultation',
        progressLabel:
            'Telemedicine, facilities, laboratory tests, and pharmacy support',
      ),
      services: [
        MedSphereService(
          id: 'service-telemedicine',
          title: 'Telemedicine consults',
          subtitle: 'Book or join professional consultations when available',
          itemCount: 8,
          tags: ['consults', 'professional-review'],
        ),
        MedSphereService(
          id: 'service-hospital-directory',
          title: 'Hospital directory',
          subtitle: 'Compare verified care locations and service categories',
          itemCount: 14,
          tags: ['hospitals', 'verified'],
        ),
        MedSphereService(
          id: 'service-laboratory-tests',
          title: 'Laboratory tests',
          subtitle:
              'Review test access points without exposing clinical records',
          itemCount: 11,
          tags: ['labs', 'review-gated'],
        ),
        MedSphereService(
          id: 'service-pharmacy',
          title: 'Pharmacy',
          subtitle: 'Locate legitimacy-reviewed pharmacy support',
          itemCount: 9,
          tags: ['pharmacy', 'legitimacy'],
        ),
      ],
      specialists: [
        MedSphereSpecialist(
          id: 'specialist-adebayo',
          name: 'Dr. Kemi Adebayo',
          credential: 'Family physician',
          specialty: 'Primary care coordination',
          availabilityLabel: 'Available today',
          verified: true,
        ),
        MedSphereSpecialist(
          id: 'specialist-okafor',
          name: 'Dr. Chinedu Okafor',
          credential: 'Internal medicine',
          specialty: 'Chronic care review',
          availabilityLabel: 'Next slot tomorrow',
          verified: true,
        ),
        MedSphereSpecialist(
          id: 'specialist-hassan',
          name: 'Nurse Aisha Hassan',
          credential: 'Clinical nurse educator',
          specialty: 'Care preparation and follow-up',
          availabilityLabel: 'Review queue',
          verified: false,
        ),
      ],
      facilities: [
        MedSphereFacility(
          id: 'facility-civic-care',
          name: 'Civic Care Hospital',
          facilityType: 'Hospital',
          distanceLabel: '2.4 km away',
          verified: true,
        ),
        MedSphereFacility(
          id: 'facility-bridge-lab',
          name: 'Bridge Diagnostics Lab',
          facilityType: 'Lab',
          distanceLabel: '3.1 km away',
          verified: true,
        ),
        MedSphereFacility(
          id: 'facility-greenwell-pharmacy',
          name: 'Greenwell Pharmacy',
          facilityType: 'Pharmacy',
          distanceLabel: '1.6 km away',
          verified: true,
        ),
      ],
      safety: MedSphereSafetyNote(
        nonDiagnostic: true,
        escalationCopy:
            'MedSphere helps organize healthcare access and trusted provider '
            'options. It does not diagnose, prescribe, or expose clinical '
            'records. For urgent symptoms, medication decisions, or emergency '
            'concerns, contact a qualified professional or local emergency '
            'services immediately.',
      ),
      reliability: MedSphereDataReliability.offlineFallback,
      fallbackReason: 'demo_seed',
    );
  }

  bool get isLive => reliability == MedSphereDataReliability.live;
  bool get isCached => reliability == MedSphereDataReliability.cached;
  bool get isOfflineFallback =>
      reliability == MedSphereDataReliability.offlineFallback;
  bool get usesOfflineResilience => isCached || isOfflineFallback;

  int get verifiedSpecialistCount =>
      specialists.where((specialist) => specialist.verified).length;

  String get resilienceLabel {
    return switch (reliability) {
      MedSphereDataReliability.live => 'Live',
      MedSphereDataReliability.cached => 'Cached',
      MedSphereDataReliability.offlineFallback => 'Offline',
    };
  }

  String get resilienceDescription {
    return switch (reliability) {
      MedSphereDataReliability.live =>
        'Showing the latest MedSphere care access content.',
      MedSphereDataReliability.cached =>
        'Showing your last loaded MedSphere content while the service reconnects.',
      MedSphereDataReliability.offlineFallback =>
        'Showing bundled MedSphere highlights until the district service returns.',
    };
  }

  MedSphereHomeSnapshot asLive() =>
      copyWith(reliability: MedSphereDataReliability.live, clearFallback: true);

  MedSphereHomeSnapshot asCached({String? reason}) => copyWith(
    reliability: MedSphereDataReliability.cached,
    fallbackReason: reason ?? fallbackReason,
  );

  MedSphereHomeSnapshot asOfflineFallback({String? reason}) => copyWith(
    reliability: MedSphereDataReliability.offlineFallback,
    fallbackReason: reason ?? fallbackReason,
  );

  MedSphereHomeSnapshot copyWith({
    String? generatedAt,
    MedSphereCareFocus? focus,
    List<MedSphereService>? services,
    List<MedSphereSpecialist>? specialists,
    List<MedSphereFacility>? facilities,
    MedSphereSafetyNote? safety,
    MedSphereDataReliability? reliability,
    String? fallbackReason,
    bool clearFallback = false,
  }) {
    return MedSphereHomeSnapshot(
      generatedAt: generatedAt ?? this.generatedAt,
      focus: focus ?? this.focus,
      services: List<MedSphereService>.unmodifiable(services ?? this.services),
      specialists: List<MedSphereSpecialist>.unmodifiable(
        specialists ?? this.specialists,
      ),
      facilities: List<MedSphereFacility>.unmodifiable(
        facilities ?? this.facilities,
      ),
      safety: safety ?? this.safety,
      reliability: reliability ?? this.reliability,
      fallbackReason: clearFallback
          ? null
          : (fallbackReason ?? this.fallbackReason),
    );
  }
}

class MedSphereCareFocus {
  final String focusId;
  final String focusLabel;
  final String title;
  final String summary;
  final String nextStep;
  final String progressLabel;

  const MedSphereCareFocus({
    required this.focusId,
    required this.focusLabel,
    required this.title,
    required this.summary,
    required this.nextStep,
    required this.progressLabel,
  });

  factory MedSphereCareFocus.fromJson(Map<String, Object?> json) {
    return MedSphereCareFocus(
      focusId: ApiJson.stringValue(json['focusId'], 'care'),
      focusLabel: ApiJson.stringValue(json['focusLabel'], 'Care access'),
      title: ApiJson.stringValue(json['title']),
      summary: ApiJson.stringValue(json['summary']),
      nextStep: ApiJson.stringValue(json['nextStep'], 'Book consultation'),
      progressLabel: ApiJson.stringValue(json['progressLabel']),
    );
  }
}

class MedSphereService {
  final String id;
  final String title;
  final String subtitle;
  final int itemCount;
  final List<String> tags;

  const MedSphereService({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.itemCount,
    required this.tags,
  });

  factory MedSphereService.fromJson(Map<String, Object?> json) {
    return MedSphereService(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      subtitle: ApiJson.stringValue(json['subtitle']),
      itemCount: ApiJson.intValue(json['itemCount']),
      tags: ApiJson.stringList(json['tags']),
    );
  }
}

class MedSphereSpecialist {
  final String id;
  final String name;
  final String credential;
  final String specialty;
  final String availabilityLabel;
  final bool verified;

  const MedSphereSpecialist({
    required this.id,
    required this.name,
    required this.credential,
    required this.specialty,
    required this.availabilityLabel,
    required this.verified,
  });

  factory MedSphereSpecialist.fromJson(Map<String, Object?> json) {
    return MedSphereSpecialist(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      credential: ApiJson.stringValue(json['credential']),
      specialty: ApiJson.stringValue(json['specialty']),
      availabilityLabel: ApiJson.stringValue(
        json['availabilityLabel'],
        'Availability pending',
      ),
      verified: ApiJson.boolValue(json['verified']),
    );
  }
}

class MedSphereFacility {
  final String id;
  final String name;
  final String facilityType;
  final String distanceLabel;
  final bool verified;

  const MedSphereFacility({
    required this.id,
    required this.name,
    required this.facilityType,
    required this.distanceLabel,
    required this.verified,
  });

  factory MedSphereFacility.fromJson(Map<String, Object?> json) {
    return MedSphereFacility(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      facilityType: ApiJson.stringValue(json['facilityType']),
      distanceLabel: ApiJson.stringValue(json['distanceLabel']),
      verified: ApiJson.boolValue(json['verified']),
    );
  }
}

class MedSphereSafetyNote {
  final bool nonDiagnostic;
  final String escalationCopy;

  const MedSphereSafetyNote({
    required this.nonDiagnostic,
    required this.escalationCopy,
  });

  factory MedSphereSafetyNote.fromJson(Map<String, Object?> json) {
    return MedSphereSafetyNote(
      nonDiagnostic: ApiJson.boolValue(json['nonDiagnostic'], true),
      escalationCopy: ApiJson.stringValue(
        json['escalationCopy'],
        'MedSphere helps organize care access, not diagnosis or treatment. '
        'It does not prescribe or expose clinical records. For urgent '
        'symptoms or emergency concerns, contact a qualified professional '
        'or emergency services.',
      ),
    );
  }
}
