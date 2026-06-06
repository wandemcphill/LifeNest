import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';

/// Repository for the HerbalNest (traditional medicine) district home.
///
/// HerbalNest is regulatory-sensitive. The bundled seed and parsed snapshots
/// are expected to stay education-only: no outcome promises, no care promises,
/// no commerce flow, and a prominent safety note on every render.
///
/// NOTE: `homePath` is not yet served by the API. Until
/// `GET /districts/herbalnest/home` exists, live fetches fall back to cached
/// data or the bundled education-only seed.
class HerbalNestRepository {
  static const String homePath = '/districts/herbalnest/home';

  final ApiClient _apiClient;
  final HerbalNestHomeCache _cache;

  HerbalNestRepository(this._apiClient, {HerbalNestHomeCache? cache})
    : _cache = cache ?? HerbalNestHomeCache();

  Future<HerbalNestHomeSnapshot> fetchHome() async {
    final response = await _apiClient.get(homePath);
    return HerbalNestHomeSnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<HerbalNestHomeSnapshot> fetchHomeWithFallback({
    HerbalNestHomeSnapshot? fallback,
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
      return (fallback ?? HerbalNestHomeSnapshot.demo()).asOfflineFallback(
        reason: 'repository_unavailable',
      );
    }
  }
}

class HerbalNestHomeCache {
  HerbalNestHomeSnapshot? _snapshot;

  HerbalNestHomeSnapshot? read() {
    final snapshot = _snapshot;
    return snapshot?.asCached();
  }

  void write(HerbalNestHomeSnapshot snapshot) {
    _snapshot = snapshot.asLive();
  }

  void clear() {
    _snapshot = null;
  }
}

enum HerbalNestDataReliability { live, cached, offlineFallback }

class HerbalNestHomeSnapshot {
  final String generatedAt;
  final HerbalNestEducationFocus focus;
  final List<HerbalNestCollection> collections;
  final List<HerbalNestLearningCircle> circles;
  final List<HerbalNestPractitioner> practitioners;
  final HerbalNestSafetyNote safety;
  final HerbalNestDataReliability reliability;
  final String? fallbackReason;

  const HerbalNestHomeSnapshot({
    required this.generatedAt,
    required this.focus,
    required this.collections,
    required this.circles,
    required this.practitioners,
    required this.safety,
    this.reliability = HerbalNestDataReliability.live,
    this.fallbackReason,
  });

  factory HerbalNestHomeSnapshot.fromJson(Map<String, Object?> json) {
    return HerbalNestHomeSnapshot(
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      focus: HerbalNestEducationFocus.fromJson(ApiJson.map(json['focus'])),
      collections: ApiJson.mapList(
        json['collections'],
      ).map(HerbalNestCollection.fromJson).toList(growable: false),
      circles: ApiJson.mapList(
        json['circles'],
      ).map(HerbalNestLearningCircle.fromJson).toList(growable: false),
      practitioners: ApiJson.mapList(
        json['practitioners'],
      ).map(HerbalNestPractitioner.fromJson).toList(growable: false),
      safety: HerbalNestSafetyNote.fromJson(ApiJson.map(json['safety'])),
    );
  }

  factory HerbalNestHomeSnapshot.demo() {
    return const HerbalNestHomeSnapshot(
      generatedAt: '2026-06-06T00:00:00.000Z',
      focus: HerbalNestEducationFocus(
        topicId: 'traditional-wellness-safety',
        topicLabel: 'Traditional Medicine - education only',
        title: 'Learn about traditional wellness, safely',
        summary:
            'Explore cultural practices with source awareness, herb safety, '
            'and questions to take to a qualified professional.',
        nextStep: 'Review safety checklist',
        progressLabel: 'Education-first guidance for careful learning',
      ),
      collections: [
        HerbalNestCollection(
          id: 'col-traditional-practices',
          title: 'Traditional practices, respectfully explained',
          subtitle:
              'Cultural context, preparation basics, and safety questions',
          itemCount: 10,
          tags: ['education', 'culture'],
        ),
        HerbalNestCollection(
          id: 'col-herb-safety',
          title: 'Herb safety fundamentals',
          subtitle:
              'Identification, storage, sourcing questions, and careful use',
          itemCount: 8,
          tags: ['safety', 'herbs'],
        ),
        HerbalNestCollection(
          id: 'col-medication-awareness',
          title: 'Medication interaction awareness',
          subtitle:
              'What to ask before combining herbs with prescribed medication',
          itemCount: 6,
          tags: ['medication', 'questions'],
        ),
        HerbalNestCollection(
          id: 'col-practitioner-questions',
          title: 'Questions for a qualified professional',
          subtitle:
              'Prepare a neutral checklist before discussing traditional use',
          itemCount: 7,
          tags: ['checklist', 'professional'],
        ),
      ],
      circles: [
        HerbalNestLearningCircle(
          id: 'circle-safety-orientation',
          title: 'Herb safety orientation',
          host: 'Herbalist Amina Okafor',
          schedule: 'Live now - Wednesdays 6:00 PM',
          isLive: true,
          attendeeCount: 31,
          moderated: true,
        ),
        HerbalNestLearningCircle(
          id: 'circle-culture-not-claims',
          title: 'Culture, history, and careful language',
          host: 'Dr. Sade Bello',
          schedule: 'Fridays 5:30 PM',
          isLive: false,
          attendeeCount: 18,
          moderated: true,
        ),
      ],
      practitioners: [
        HerbalNestPractitioner(
          id: 'practitioner-amina',
          name: 'Herbalist Amina Okafor',
          credential: 'Verified herbalist',
          specialty: 'Herb safety education',
          verified: true,
        ),
        HerbalNestPractitioner(
          id: 'practitioner-sade',
          name: 'Dr. Sade Bello',
          credential: 'Ethnobotany educator',
          specialty: 'Traditional practice literacy',
          verified: true,
        ),
        HerbalNestPractitioner(
          id: 'practitioner-kunle',
          name: 'Kunle Adeyemi',
          credential: 'Community educator',
          specialty: 'Cultural learning sessions',
          verified: false,
        ),
      ],
      safety: HerbalNestSafetyNote(
        regulatoryCopy:
            'Educational only — not medical advice. Some remedies interact '
            'with medication. Consult a qualified professional.',
      ),
      reliability: HerbalNestDataReliability.offlineFallback,
      fallbackReason: 'demo_seed',
    );
  }

  bool get isLive => reliability == HerbalNestDataReliability.live;
  bool get isCached => reliability == HerbalNestDataReliability.cached;
  bool get isOfflineFallback =>
      reliability == HerbalNestDataReliability.offlineFallback;
  bool get usesOfflineResilience => isCached || isOfflineFallback;

  int get liveCircleCount => circles.where((circle) => circle.isLive).length;
  int get verifiedPractitionerCount =>
      practitioners.where((practitioner) => practitioner.verified).length;

  String get resilienceLabel {
    return switch (reliability) {
      HerbalNestDataReliability.live => 'Live',
      HerbalNestDataReliability.cached => 'Cached',
      HerbalNestDataReliability.offlineFallback => 'Offline',
    };
  }

  String get resilienceDescription {
    return switch (reliability) {
      HerbalNestDataReliability.live =>
        'Showing the latest HerbalNest education from the district service.',
      HerbalNestDataReliability.cached =>
        'Showing your last loaded HerbalNest education while the service reconnects.',
      HerbalNestDataReliability.offlineFallback =>
        'Showing bundled HerbalNest education until the district service returns.',
    };
  }

  HerbalNestHomeSnapshot asLive() => copyWith(
    reliability: HerbalNestDataReliability.live,
    clearFallback: true,
  );

  HerbalNestHomeSnapshot asCached({String? reason}) => copyWith(
    reliability: HerbalNestDataReliability.cached,
    fallbackReason: reason ?? fallbackReason,
  );

  HerbalNestHomeSnapshot asOfflineFallback({String? reason}) => copyWith(
    reliability: HerbalNestDataReliability.offlineFallback,
    fallbackReason: reason ?? fallbackReason,
  );

  HerbalNestHomeSnapshot copyWith({
    String? generatedAt,
    HerbalNestEducationFocus? focus,
    List<HerbalNestCollection>? collections,
    List<HerbalNestLearningCircle>? circles,
    List<HerbalNestPractitioner>? practitioners,
    HerbalNestSafetyNote? safety,
    HerbalNestDataReliability? reliability,
    String? fallbackReason,
    bool clearFallback = false,
  }) {
    return HerbalNestHomeSnapshot(
      generatedAt: generatedAt ?? this.generatedAt,
      focus: focus ?? this.focus,
      collections: List<HerbalNestCollection>.unmodifiable(
        collections ?? this.collections,
      ),
      circles: List<HerbalNestLearningCircle>.unmodifiable(
        circles ?? this.circles,
      ),
      practitioners: List<HerbalNestPractitioner>.unmodifiable(
        practitioners ?? this.practitioners,
      ),
      safety: safety ?? this.safety,
      reliability: reliability ?? this.reliability,
      fallbackReason: clearFallback
          ? null
          : (fallbackReason ?? this.fallbackReason),
    );
  }
}

class HerbalNestEducationFocus {
  final String topicId;
  final String topicLabel;
  final String title;
  final String summary;
  final String nextStep;
  final String progressLabel;

  const HerbalNestEducationFocus({
    required this.topicId,
    required this.topicLabel,
    required this.title,
    required this.summary,
    required this.nextStep,
    required this.progressLabel,
  });

  factory HerbalNestEducationFocus.fromJson(Map<String, Object?> json) {
    return HerbalNestEducationFocus(
      topicId: ApiJson.stringValue(json['topicId'], 'education'),
      topicLabel: ApiJson.stringValue(
        json['topicLabel'],
        'Traditional Medicine - education only',
      ),
      title: ApiJson.stringValue(json['title']),
      summary: ApiJson.stringValue(json['summary']),
      nextStep: ApiJson.stringValue(json['nextStep'], 'Review safety checklist'),
      progressLabel: ApiJson.stringValue(json['progressLabel']),
    );
  }
}

class HerbalNestCollection {
  final String id;
  final String title;
  final String subtitle;
  final int itemCount;
  final List<String> tags;

  const HerbalNestCollection({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.itemCount,
    required this.tags,
  });

  factory HerbalNestCollection.fromJson(Map<String, Object?> json) {
    return HerbalNestCollection(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      subtitle: ApiJson.stringValue(json['subtitle']),
      itemCount: ApiJson.intValue(json['itemCount']),
      tags: ApiJson.stringList(json['tags']),
    );
  }
}

class HerbalNestLearningCircle {
  final String id;
  final String title;
  final String host;
  final String schedule;
  final bool isLive;
  final int attendeeCount;
  final bool moderated;

  const HerbalNestLearningCircle({
    required this.id,
    required this.title,
    required this.host,
    required this.schedule,
    required this.isLive,
    required this.attendeeCount,
    required this.moderated,
  });

  factory HerbalNestLearningCircle.fromJson(Map<String, Object?> json) {
    return HerbalNestLearningCircle(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      host: ApiJson.stringValue(json['host']),
      schedule: ApiJson.stringValue(json['schedule']),
      isLive: ApiJson.boolValue(json['isLive']),
      attendeeCount: ApiJson.intValue(json['attendeeCount']),
      moderated: ApiJson.boolValue(json['moderated'], true),
    );
  }
}

class HerbalNestPractitioner {
  final String id;
  final String name;
  final String credential;
  final String specialty;
  final bool verified;

  const HerbalNestPractitioner({
    required this.id,
    required this.name,
    required this.credential,
    required this.specialty,
    required this.verified,
  });

  factory HerbalNestPractitioner.fromJson(Map<String, Object?> json) {
    return HerbalNestPractitioner(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      credential: ApiJson.stringValue(json['credential']),
      specialty: ApiJson.stringValue(json['specialty']),
      verified: ApiJson.boolValue(json['verified']),
    );
  }
}

class HerbalNestSafetyNote {
  final String regulatoryCopy;

  const HerbalNestSafetyNote({required this.regulatoryCopy});

  factory HerbalNestSafetyNote.fromJson(Map<String, Object?> json) {
    return HerbalNestSafetyNote(
      regulatoryCopy: ApiJson.stringValue(
        json['regulatoryCopy'],
        'Educational only — not medical advice. Some remedies interact with '
            'medication. Consult a qualified professional.',
      ),
    );
  }
}
