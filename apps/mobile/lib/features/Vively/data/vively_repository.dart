import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';

/// Repository for the Vively (women's wellness) district home experience.
///
/// Mirrors the resilient repository pattern used across the app (see
/// `HealthVaultRepository`): a live fetch is attempted first, then a cached
/// snapshot, then a bundled safe demo seed. The screen therefore always has
/// honest, district-appropriate content to render even before the backend
/// district endpoint exists.
///
/// NOTE: `homePath` is not yet served by the API (districts have no mobile
/// backend wiring yet — see docs/APP_AUDIT_REPORT.md). Until it exists, live
/// fetches fail and the screen falls back to the cached/offline seed. When the
/// backend adds `GET /districts/vively/home`, this repository works live with
/// no screen changes.
class VivelyRepository {
  static const String homePath = '/districts/vively/home';

  final ApiClient _apiClient;
  final VivelyHomeCache _cache;

  VivelyRepository(this._apiClient, {VivelyHomeCache? cache})
    : _cache = cache ?? VivelyHomeCache();

  /// Live fetch. Overridable so tests can supply deterministic data without a
  /// real HTTP client.
  Future<VivelyHomeSnapshot> fetchHome() async {
    final response = await _apiClient.get(homePath);
    return VivelyHomeSnapshot.fromJson(ApiJson.map(response.body));
  }

  /// Live → cached → offline-seed resolution. Never throws.
  Future<VivelyHomeSnapshot> fetchHomeWithFallback({
    VivelyHomeSnapshot? fallback,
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
      return (fallback ?? VivelyHomeSnapshot.demo()).asOfflineFallback(
        reason: 'repository_unavailable',
      );
    }
  }
}

class VivelyHomeCache {
  VivelyHomeSnapshot? _snapshot;

  VivelyHomeSnapshot? read() {
    final snapshot = _snapshot;
    return snapshot?.asCached();
  }

  void write(VivelyHomeSnapshot snapshot) {
    _snapshot = snapshot.asLive();
  }

  void clear() {
    _snapshot = null;
  }
}

enum VivelyDataReliability { live, cached, offlineFallback }

class VivelyHomeSnapshot {
  final String generatedAt;
  final VivelyWellnessFocus focus;
  final List<VivelyCollection> collections;
  final List<VivelyCircle> circles;
  final List<VivelyGuide> guides;
  final VivelySafetyNote safety;
  final VivelyDataReliability reliability;
  final String? fallbackReason;

  const VivelyHomeSnapshot({
    required this.generatedAt,
    required this.focus,
    required this.collections,
    required this.circles,
    required this.guides,
    required this.safety,
    this.reliability = VivelyDataReliability.live,
    this.fallbackReason,
  });

  factory VivelyHomeSnapshot.fromJson(Map<String, Object?> json) {
    return VivelyHomeSnapshot(
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      focus: VivelyWellnessFocus.fromJson(ApiJson.map(json['focus'])),
      collections: ApiJson.mapList(
        json['collections'],
      ).map(VivelyCollection.fromJson).toList(growable: false),
      circles: ApiJson.mapList(
        json['circles'],
      ).map(VivelyCircle.fromJson).toList(growable: false),
      guides: ApiJson.mapList(
        json['guides'],
      ).map(VivelyGuide.fromJson).toList(growable: false),
      safety: VivelySafetyNote.fromJson(ApiJson.map(json['safety'])),
    );
  }

  /// Bundled, safe, non-diagnostic seed used offline and in previews/tests.
  factory VivelyHomeSnapshot.demo() {
    return const VivelyHomeSnapshot(
      generatedAt: '2026-06-05T00:00:00.000Z',
      focus: VivelyWellnessFocus(
        phaseId: 'cycle_follicular',
        phaseLabel: 'Cycle • Follicular phase',
        title: 'A calm window to plan and move',
        summary:
            'Energy often rises in this phase. A good time for gentle strength '
            'work, planning appointments, and logging how you feel.',
        nextStep: 'Log today\'s check-in',
        progressLabel: 'Day 9 of your tracked cycle',
      ),
      collections: [
        VivelyCollection(
          id: 'col-fertility-basics',
          title: 'Fertility, simply explained',
          subtitle: 'Cycles, ovulation windows, and when to ask a professional',
          itemCount: 12,
          tags: ['fertility', 'education'],
        ),
        VivelyCollection(
          id: 'col-antenatal',
          title: 'Antenatal journey',
          subtitle: 'Trimester-by-trimester guidance and red-flag awareness',
          itemCount: 18,
          tags: ['pregnancy', 'antenatal'],
        ),
        VivelyCollection(
          id: 'col-menopause',
          title: 'Menopause, without the myths',
          subtitle: 'Symptoms, support options, and self-advocacy',
          itemCount: 9,
          tags: ['menopause', 'midlife'],
        ),
        VivelyCollection(
          id: 'col-mind',
          title: 'Mind and mood',
          subtitle: 'Stress, sleep, and emotional wellbeing for women',
          itemCount: 14,
          tags: ['mental-health', 'wellbeing'],
        ),
      ],
      circles: [
        VivelyCircle(
          id: 'circle-firsttime-mothers',
          title: 'First-time mothers circle',
          host: 'Midwife Ngozi Eze',
          schedule: 'Live now • Tuesdays 7:00 PM',
          isLive: true,
          attendeeCount: 42,
          anonymousAllowed: true,
        ),
        VivelyCircle(
          id: 'circle-fertility-support',
          title: 'Trying to conceive — gentle support',
          host: 'Dr. Amara Nwosu',
          schedule: 'Thursdays 6:30 PM',
          isLive: false,
          attendeeCount: 28,
          anonymousAllowed: true,
        ),
        VivelyCircle(
          id: 'circle-menopause-cafe',
          title: 'Menopause café',
          host: 'Nurse Tolu Bello',
          schedule: 'Saturdays 11:00 AM',
          isLive: false,
          attendeeCount: 19,
          anonymousAllowed: false,
        ),
      ],
      guides: [
        VivelyGuide(
          id: 'guide-amara',
          name: 'Dr. Amara Nwosu',
          credential: 'OB-GYN',
          specialty: 'Fertility & antenatal care',
          verified: true,
        ),
        VivelyGuide(
          id: 'guide-ngozi',
          name: 'Ngozi Eze',
          credential: 'Registered midwife',
          specialty: 'Pregnancy & newborn support',
          verified: true,
        ),
        VivelyGuide(
          id: 'guide-tolu',
          name: 'Tolu Bello',
          credential: 'Women\'s health nurse',
          specialty: 'Menopause & midlife wellbeing',
          verified: false,
        ),
      ],
      safety: VivelySafetyNote(
        nonDiagnostic: true,
        escalationCopy:
            'Vively shares education and community support, not a diagnosis. '
            'For symptoms, urgent concerns, medication, or treatment decisions, '
            'contact a qualified professional or local emergency services.',
      ),
      reliability: VivelyDataReliability.offlineFallback,
      fallbackReason: 'demo_seed',
    );
  }

  bool get isLive => reliability == VivelyDataReliability.live;
  bool get isCached => reliability == VivelyDataReliability.cached;
  bool get isOfflineFallback =>
      reliability == VivelyDataReliability.offlineFallback;
  bool get usesOfflineResilience => isCached || isOfflineFallback;

  int get liveCircleCount => circles.where((circle) => circle.isLive).length;

  String get resilienceLabel {
    return switch (reliability) {
      VivelyDataReliability.live => 'Live',
      VivelyDataReliability.cached => 'Cached',
      VivelyDataReliability.offlineFallback => 'Offline',
    };
  }

  String get resilienceDescription {
    return switch (reliability) {
      VivelyDataReliability.live =>
        'Showing the latest Vively content from the wellness service.',
      VivelyDataReliability.cached =>
        'Showing your last loaded Vively content while the service reconnects.',
      VivelyDataReliability.offlineFallback =>
        'Showing bundled Vively highlights until the wellness service returns.',
    };
  }

  VivelyHomeSnapshot asLive() =>
      copyWith(reliability: VivelyDataReliability.live, clearFallback: true);

  VivelyHomeSnapshot asCached({String? reason}) => copyWith(
    reliability: VivelyDataReliability.cached,
    fallbackReason: reason ?? fallbackReason,
  );

  VivelyHomeSnapshot asOfflineFallback({String? reason}) => copyWith(
    reliability: VivelyDataReliability.offlineFallback,
    fallbackReason: reason ?? fallbackReason,
  );

  VivelyHomeSnapshot copyWith({
    String? generatedAt,
    VivelyWellnessFocus? focus,
    List<VivelyCollection>? collections,
    List<VivelyCircle>? circles,
    List<VivelyGuide>? guides,
    VivelySafetyNote? safety,
    VivelyDataReliability? reliability,
    String? fallbackReason,
    bool clearFallback = false,
  }) {
    return VivelyHomeSnapshot(
      generatedAt: generatedAt ?? this.generatedAt,
      focus: focus ?? this.focus,
      collections: List<VivelyCollection>.unmodifiable(
        collections ?? this.collections,
      ),
      circles: List<VivelyCircle>.unmodifiable(circles ?? this.circles),
      guides: List<VivelyGuide>.unmodifiable(guides ?? this.guides),
      safety: safety ?? this.safety,
      reliability: reliability ?? this.reliability,
      fallbackReason: clearFallback
          ? null
          : (fallbackReason ?? this.fallbackReason),
    );
  }
}

class VivelyWellnessFocus {
  final String phaseId;
  final String phaseLabel;
  final String title;
  final String summary;
  final String nextStep;
  final String progressLabel;

  const VivelyWellnessFocus({
    required this.phaseId,
    required this.phaseLabel,
    required this.title,
    required this.summary,
    required this.nextStep,
    required this.progressLabel,
  });

  factory VivelyWellnessFocus.fromJson(Map<String, Object?> json) {
    return VivelyWellnessFocus(
      phaseId: ApiJson.stringValue(json['phaseId'], 'general'),
      phaseLabel: ApiJson.stringValue(json['phaseLabel'], 'Your wellness'),
      title: ApiJson.stringValue(json['title']),
      summary: ApiJson.stringValue(json['summary']),
      nextStep: ApiJson.stringValue(json['nextStep'], 'Log a check-in'),
      progressLabel: ApiJson.stringValue(json['progressLabel']),
    );
  }
}

class VivelyCollection {
  final String id;
  final String title;
  final String subtitle;
  final int itemCount;
  final List<String> tags;

  const VivelyCollection({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.itemCount,
    required this.tags,
  });

  factory VivelyCollection.fromJson(Map<String, Object?> json) {
    return VivelyCollection(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      subtitle: ApiJson.stringValue(json['subtitle']),
      itemCount: ApiJson.intValue(json['itemCount']),
      tags: ApiJson.stringList(json['tags']),
    );
  }
}

class VivelyCircle {
  final String id;
  final String title;
  final String host;
  final String schedule;
  final bool isLive;
  final int attendeeCount;
  final bool anonymousAllowed;

  const VivelyCircle({
    required this.id,
    required this.title,
    required this.host,
    required this.schedule,
    required this.isLive,
    required this.attendeeCount,
    required this.anonymousAllowed,
  });

  factory VivelyCircle.fromJson(Map<String, Object?> json) {
    return VivelyCircle(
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

class VivelyGuide {
  final String id;
  final String name;
  final String credential;
  final String specialty;
  final bool verified;

  const VivelyGuide({
    required this.id,
    required this.name,
    required this.credential,
    required this.specialty,
    required this.verified,
  });

  factory VivelyGuide.fromJson(Map<String, Object?> json) {
    return VivelyGuide(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      credential: ApiJson.stringValue(json['credential']),
      specialty: ApiJson.stringValue(json['specialty']),
      verified: ApiJson.boolValue(json['verified']),
    );
  }
}

class VivelySafetyNote {
  final bool nonDiagnostic;
  final String escalationCopy;

  const VivelySafetyNote({
    required this.nonDiagnostic,
    required this.escalationCopy,
  });

  factory VivelySafetyNote.fromJson(Map<String, Object?> json) {
    return VivelySafetyNote(
      nonDiagnostic: ApiJson.boolValue(json['nonDiagnostic'], true),
      escalationCopy: ApiJson.stringValue(
        json['escalationCopy'],
        'Vively shares education and support, not a diagnosis. For urgent '
            'concerns, contact a qualified professional or emergency services.',
      ),
    );
  }
}
