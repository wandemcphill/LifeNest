import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';

/// Repository for the ThriveMen (men's wellness) district home experience.
///
/// A live fetch is attempted first, then a cached snapshot, then a bundled
/// non-diagnostic seed. The screen always has calm district content even before
/// the backend district endpoint exists.
class ThriveMenRepository {
  static const String homePath = '/districts/thrivemen/home';

  final ApiClient _apiClient;
  final ThriveMenHomeCache _cache;

  ThriveMenRepository(this._apiClient, {ThriveMenHomeCache? cache})
    : _cache = cache ?? ThriveMenHomeCache();

  Future<ThriveMenHomeSnapshot> fetchHome() async {
    final response = await _apiClient.get(homePath);
    return ThriveMenHomeSnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<ThriveMenHomeSnapshot> fetchHomeWithFallback({
    ThriveMenHomeSnapshot? fallback,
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
      return (fallback ?? ThriveMenHomeSnapshot.demo()).asOfflineFallback(
        reason: 'repository_unavailable',
      );
    }
  }
}

class ThriveMenHomeCache {
  ThriveMenHomeSnapshot? _snapshot;

  ThriveMenHomeSnapshot? read() {
    final snapshot = _snapshot;
    return snapshot?.asCached();
  }

  void write(ThriveMenHomeSnapshot snapshot) {
    _snapshot = snapshot.asLive();
  }

  void clear() {
    _snapshot = null;
  }
}

enum ThriveMenDataReliability { live, cached, offlineFallback }

class ThriveMenHomeSnapshot {
  final String generatedAt;
  final ThriveMenWellnessFocus focus;
  final List<ThriveMenCollection> collections;
  final List<ThriveMenCircle> circles;
  final List<ThriveMenGuide> guides;
  final ThriveMenSafetyNote safety;
  final ThriveMenDataReliability reliability;
  final String? fallbackReason;

  const ThriveMenHomeSnapshot({
    required this.generatedAt,
    required this.focus,
    required this.collections,
    required this.circles,
    required this.guides,
    required this.safety,
    this.reliability = ThriveMenDataReliability.live,
    this.fallbackReason,
  });

  factory ThriveMenHomeSnapshot.fromJson(Map<String, Object?> json) {
    return ThriveMenHomeSnapshot(
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      focus: ThriveMenWellnessFocus.fromJson(ApiJson.map(json['focus'])),
      collections: ApiJson.mapList(
        json['collections'],
      ).map(ThriveMenCollection.fromJson).toList(growable: false),
      circles: ApiJson.mapList(
        json['circles'],
      ).map(ThriveMenCircle.fromJson).toList(growable: false),
      guides: ApiJson.mapList(
        json['guides'],
      ).map(ThriveMenGuide.fromJson).toList(growable: false),
      safety: ThriveMenSafetyNote.fromJson(ApiJson.map(json['safety'])),
    );
  }

  factory ThriveMenHomeSnapshot.demo() {
    return const ThriveMenHomeSnapshot(
      generatedAt: '2026-06-06T00:00:00.000Z',
      focus: ThriveMenWellnessFocus(
        phaseId: 'strength_mind_checkin',
        phaseLabel: 'Strength & mind check-in',
        title: 'A steady check-in for body and mind',
        summary:
            'Notice stress, sleep, movement, and what support would help today. '
            'Use this as a reflection aid, not a diagnosis.',
        nextStep: 'Log strength & mind check-in',
        progressLabel: 'Next step: choose one realistic support action today',
      ),
      collections: [
        ThriveMenCollection(
          id: 'col-mental-health-stress',
          title: 'Mental health & stress',
          subtitle: 'Stress literacy, sleep pressure, and support prompts',
          itemCount: 12,
          tags: ['mental-health', 'stress'],
        ),
        ThriveMenCollection(
          id: 'col-fitness-strength',
          title: 'Fitness & strength',
          subtitle: 'Movement education, recovery basics, and consistency cues',
          itemCount: 10,
          tags: ['fitness', 'strength'],
        ),
        ThriveMenCollection(
          id: 'col-fatherhood',
          title: 'Fatherhood',
          subtitle: 'Caregiving, communication, and family wellbeing support',
          itemCount: 8,
          tags: ['fatherhood', 'family'],
        ),
        ThriveMenCollection(
          id: 'col-preventive-screening',
          title: 'Preventive screening',
          subtitle:
              'Heart and prostate awareness education, with professional review',
          itemCount: 9,
          tags: ['screening', 'education'],
        ),
      ],
      circles: [
        ThriveMenCircle(
          id: 'circle-stress-reset',
          title: "Men's stress reset circle",
          host: 'Coach Daniel Okafor',
          schedule: 'Live now - Wednesdays 7:00 PM',
          isLive: true,
          attendeeCount: 36,
          anonymousAllowed: true,
        ),
        ThriveMenCircle(
          id: 'circle-new-dads',
          title: 'New dads support circle',
          host: 'Dr. Ibrahim Sani',
          schedule: 'Fridays 6:30 PM',
          isLive: false,
          attendeeCount: 24,
          anonymousAllowed: true,
        ),
        ThriveMenCircle(
          id: 'circle-screening-talk',
          title: 'Screening questions, explained',
          host: 'Nurse Chinedu Ade',
          schedule: 'Saturdays 10:00 AM',
          isLive: false,
          attendeeCount: 18,
          anonymousAllowed: false,
        ),
      ],
      guides: [
        ThriveMenGuide(
          id: 'guide-ibrahim',
          name: 'Dr. Ibrahim Sani',
          credential: 'Family physician',
          specialty: "Preventive care & men's health education",
          verified: true,
        ),
        ThriveMenGuide(
          id: 'guide-daniel',
          name: 'Daniel Okafor',
          credential: 'Certified wellness coach',
          specialty: 'Stress routines & strength habits',
          verified: true,
        ),
        ThriveMenGuide(
          id: 'guide-chinedu',
          name: 'Chinedu Ade',
          credential: 'Registered nurse',
          specialty: 'Screening awareness & care navigation',
          verified: false,
        ),
      ],
      safety: ThriveMenSafetyNote(
        nonDiagnostic: true,
        escalationCopy:
            'ThriveMen shares education and peer support, not a diagnosis. '
            'For chest pain, severe symptoms, thoughts of self-harm, or any '
            'mental-health crisis, contact local emergency services or a '
            'qualified crisis professional right away.',
      ),
      reliability: ThriveMenDataReliability.offlineFallback,
      fallbackReason: 'demo_seed',
    );
  }

  bool get isLive => reliability == ThriveMenDataReliability.live;
  bool get isCached => reliability == ThriveMenDataReliability.cached;
  bool get isOfflineFallback =>
      reliability == ThriveMenDataReliability.offlineFallback;
  bool get usesOfflineResilience => isCached || isOfflineFallback;

  int get liveCircleCount => circles.where((circle) => circle.isLive).length;

  String get resilienceLabel {
    return switch (reliability) {
      ThriveMenDataReliability.live => 'Live',
      ThriveMenDataReliability.cached => 'Cached',
      ThriveMenDataReliability.offlineFallback => 'Offline',
    };
  }

  String get resilienceDescription {
    return switch (reliability) {
      ThriveMenDataReliability.live =>
        'Showing the latest ThriveMen content from the wellness service.',
      ThriveMenDataReliability.cached =>
        'Showing your last loaded ThriveMen content while the service reconnects.',
      ThriveMenDataReliability.offlineFallback =>
        'Showing bundled ThriveMen highlights until the wellness service returns.',
    };
  }

  ThriveMenHomeSnapshot asLive() =>
      copyWith(reliability: ThriveMenDataReliability.live, clearFallback: true);

  ThriveMenHomeSnapshot asCached({String? reason}) => copyWith(
    reliability: ThriveMenDataReliability.cached,
    fallbackReason: reason ?? fallbackReason,
  );

  ThriveMenHomeSnapshot asOfflineFallback({String? reason}) => copyWith(
    reliability: ThriveMenDataReliability.offlineFallback,
    fallbackReason: reason ?? fallbackReason,
  );

  ThriveMenHomeSnapshot copyWith({
    String? generatedAt,
    ThriveMenWellnessFocus? focus,
    List<ThriveMenCollection>? collections,
    List<ThriveMenCircle>? circles,
    List<ThriveMenGuide>? guides,
    ThriveMenSafetyNote? safety,
    ThriveMenDataReliability? reliability,
    String? fallbackReason,
    bool clearFallback = false,
  }) {
    return ThriveMenHomeSnapshot(
      generatedAt: generatedAt ?? this.generatedAt,
      focus: focus ?? this.focus,
      collections: List<ThriveMenCollection>.unmodifiable(
        collections ?? this.collections,
      ),
      circles: List<ThriveMenCircle>.unmodifiable(circles ?? this.circles),
      guides: List<ThriveMenGuide>.unmodifiable(guides ?? this.guides),
      safety: safety ?? this.safety,
      reliability: reliability ?? this.reliability,
      fallbackReason: clearFallback
          ? null
          : (fallbackReason ?? this.fallbackReason),
    );
  }
}

class ThriveMenWellnessFocus {
  final String phaseId;
  final String phaseLabel;
  final String title;
  final String summary;
  final String nextStep;
  final String progressLabel;

  const ThriveMenWellnessFocus({
    required this.phaseId,
    required this.phaseLabel,
    required this.title,
    required this.summary,
    required this.nextStep,
    required this.progressLabel,
  });

  factory ThriveMenWellnessFocus.fromJson(Map<String, Object?> json) {
    return ThriveMenWellnessFocus(
      phaseId: ApiJson.stringValue(json['phaseId'], 'general'),
      phaseLabel: ApiJson.stringValue(json['phaseLabel'], 'Your wellness'),
      title: ApiJson.stringValue(json['title']),
      summary: ApiJson.stringValue(json['summary']),
      nextStep: ApiJson.stringValue(json['nextStep'], 'Log a check-in'),
      progressLabel: ApiJson.stringValue(json['progressLabel']),
    );
  }
}

class ThriveMenCollection {
  final String id;
  final String title;
  final String subtitle;
  final int itemCount;
  final List<String> tags;

  const ThriveMenCollection({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.itemCount,
    required this.tags,
  });

  factory ThriveMenCollection.fromJson(Map<String, Object?> json) {
    return ThriveMenCollection(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      subtitle: ApiJson.stringValue(json['subtitle']),
      itemCount: ApiJson.intValue(json['itemCount']),
      tags: ApiJson.stringList(json['tags']),
    );
  }
}

class ThriveMenCircle {
  final String id;
  final String title;
  final String host;
  final String schedule;
  final bool isLive;
  final int attendeeCount;
  final bool anonymousAllowed;

  const ThriveMenCircle({
    required this.id,
    required this.title,
    required this.host,
    required this.schedule,
    required this.isLive,
    required this.attendeeCount,
    required this.anonymousAllowed,
  });

  factory ThriveMenCircle.fromJson(Map<String, Object?> json) {
    return ThriveMenCircle(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      host: ApiJson.stringValue(json['host']),
      schedule: ApiJson.stringValue(json['schedule']),
      isLive: ApiJson.boolValue(json['isLive']),
      attendeeCount: ApiJson.intValue(json['attendeeCount']),
      anonymousAllowed: ApiJson.boolValue(json['anonymousAllowed']),
    );
  }
}

class ThriveMenGuide {
  final String id;
  final String name;
  final String credential;
  final String specialty;
  final bool verified;

  const ThriveMenGuide({
    required this.id,
    required this.name,
    required this.credential,
    required this.specialty,
    required this.verified,
  });

  factory ThriveMenGuide.fromJson(Map<String, Object?> json) {
    return ThriveMenGuide(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      credential: ApiJson.stringValue(json['credential']),
      specialty: ApiJson.stringValue(json['specialty']),
      verified: ApiJson.boolValue(json['verified']),
    );
  }
}

class ThriveMenSafetyNote {
  final bool nonDiagnostic;
  final String escalationCopy;

  const ThriveMenSafetyNote({
    required this.nonDiagnostic,
    required this.escalationCopy,
  });

  factory ThriveMenSafetyNote.fromJson(Map<String, Object?> json) {
    return ThriveMenSafetyNote(
      nonDiagnostic: ApiJson.boolValue(json['nonDiagnostic'], true),
      escalationCopy: ApiJson.stringValue(
        json['escalationCopy'],
        'ThriveMen shares education and support, not a diagnosis. For urgent '
        'or mental-health crisis concerns, contact a qualified professional '
        'or emergency services.',
      ),
    );
  }
}
