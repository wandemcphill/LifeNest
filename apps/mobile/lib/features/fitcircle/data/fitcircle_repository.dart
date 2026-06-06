import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';

/// Repository for the FitCircle (fitness and wellness) district home.
///
/// Mirrors the resilient district pattern: try live data, then cached data,
/// then a bundled safe demo seed. Until the backend serves this endpoint, the
/// mobile surface remains useful without pretending live data exists.
class FitCircleRepository {
  static const String homePath = '/districts/fitcircle/home';

  final ApiClient _apiClient;
  final FitCircleHomeCache _cache;

  FitCircleRepository(this._apiClient, {FitCircleHomeCache? cache})
    : _cache = cache ?? FitCircleHomeCache();

  Future<FitCircleHomeSnapshot> fetchHome() async {
    final response = await _apiClient.get(homePath);
    return FitCircleHomeSnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<FitCircleHomeSnapshot> fetchHomeWithFallback({
    FitCircleHomeSnapshot? fallback,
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
      return (fallback ?? FitCircleHomeSnapshot.demo()).asOfflineFallback(
        reason: 'repository_unavailable',
      );
    }
  }
}

class FitCircleHomeCache {
  FitCircleHomeSnapshot? _snapshot;

  FitCircleHomeSnapshot? read() {
    final snapshot = _snapshot;
    return snapshot?.asCached();
  }

  void write(FitCircleHomeSnapshot snapshot) {
    _snapshot = snapshot.asLive();
  }

  void clear() {
    _snapshot = null;
  }
}

enum FitCircleDataReliability { live, cached, offlineFallback }

class FitCircleHomeSnapshot {
  final String generatedAt;
  final FitCircleFocus focus;
  final List<FitCircleCollection> collections;
  final List<FitCircleClass> classes;
  final List<FitCircleGuide> guides;
  final FitCircleSafetyNote safety;
  final FitCircleDataReliability reliability;
  final String? fallbackReason;

  const FitCircleHomeSnapshot({
    required this.generatedAt,
    required this.focus,
    required this.collections,
    required this.classes,
    required this.guides,
    required this.safety,
    this.reliability = FitCircleDataReliability.live,
    this.fallbackReason,
  });

  factory FitCircleHomeSnapshot.fromJson(Map<String, Object?> json) {
    return FitCircleHomeSnapshot(
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      focus: FitCircleFocus.fromJson(ApiJson.map(json['focus'])),
      collections: ApiJson.mapList(
        json['collections'],
      ).map(FitCircleCollection.fromJson).toList(growable: false),
      classes: ApiJson.mapList(
        json['classes'],
      ).map(FitCircleClass.fromJson).toList(growable: false),
      guides: ApiJson.mapList(
        json['guides'],
      ).map(FitCircleGuide.fromJson).toList(growable: false),
      safety: FitCircleSafetyNote.fromJson(ApiJson.map(json['safety'])),
    );
  }

  factory FitCircleHomeSnapshot.demo() {
    return const FitCircleHomeSnapshot(
      generatedAt: '2026-06-06T00:00:00.000Z',
      focus: FitCircleFocus(
        id: 'todays-session',
        label: 'Today\'s session',
        title: 'Strength streak: day 4',
        summary:
            'A balanced 25-minute routine with warm-up, controlled strength, '
            'and a short mobility cooldown.',
        ctaLabel: 'Start today\'s session',
        progressLabel: '4-day movement streak',
      ),
      collections: [
        FitCircleCollection(
          id: 'col-live-classes',
          title: 'Live classes',
          subtitle: 'Trainer-led strength, cardio, and mobility sessions',
          itemCount: 12,
          tags: ['live', 'coached'],
        ),
        FitCircleCollection(
          id: 'col-challenges',
          title: 'Challenges',
          subtitle: 'Streak-friendly weekly goals with rest-day reminders',
          itemCount: 8,
          tags: ['streaks', 'goals'],
        ),
        FitCircleCollection(
          id: 'col-programs',
          title: 'Programs: strength, mobility, cardio',
          subtitle: 'Structured plans for different fitness levels',
          itemCount: 15,
          tags: ['strength', 'mobility', 'cardio'],
        ),
      ],
      classes: [
        FitCircleClass(
          id: 'class-morning-mobility',
          title: 'Morning mobility live class',
          host: 'Coach Sade Okafor',
          schedule: 'Live now - 20 minutes',
          isLive: true,
          attendeeCount: 64,
        ),
        FitCircleClass(
          id: 'class-strength-foundations',
          title: 'Strength foundations',
          host: 'Trainer Ade Malik',
          schedule: 'Today 6:30 PM',
          isLive: false,
          attendeeCount: 31,
        ),
        FitCircleClass(
          id: 'class-cardio-reset',
          title: 'Cardio reset live class',
          host: 'Coach Tara Bello',
          schedule: 'Live now - low impact',
          isLive: true,
          attendeeCount: 47,
        ),
      ],
      guides: [
        FitCircleGuide(
          id: 'guide-sade',
          name: 'Coach Sade Okafor',
          credential: 'Certified fitness trainer',
          specialty: 'Mobility and beginner strength',
          verified: true,
        ),
        FitCircleGuide(
          id: 'guide-ade',
          name: 'Ade Malik',
          credential: 'Strength coach',
          specialty: 'Progressive resistance training',
          verified: true,
        ),
        FitCircleGuide(
          id: 'guide-tara',
          name: 'Tara Bello',
          credential: 'Wellness coach',
          specialty: 'Low-impact cardio and recovery',
          verified: true,
        ),
      ],
      safety: FitCircleSafetyNote(
        nonDiagnostic: true,
        escalationCopy:
            'FitCircle offers general exercise guidance, not medical advice. '
            'Consult a qualified professional before starting a new program, '
            'and stop exercising if you feel unwell, dizzy, or in pain.',
      ),
      reliability: FitCircleDataReliability.offlineFallback,
      fallbackReason: 'demo_seed',
    );
  }

  bool get isLive => reliability == FitCircleDataReliability.live;
  bool get isCached => reliability == FitCircleDataReliability.cached;
  bool get isOfflineFallback =>
      reliability == FitCircleDataReliability.offlineFallback;
  bool get usesOfflineResilience => isCached || isOfflineFallback;

  int get liveClassCount => classes.where((item) => item.isLive).length;

  String get resilienceLabel {
    return switch (reliability) {
      FitCircleDataReliability.live => 'Live',
      FitCircleDataReliability.cached => 'Cached',
      FitCircleDataReliability.offlineFallback => 'Offline',
    };
  }

  String get resilienceDescription {
    return switch (reliability) {
      FitCircleDataReliability.live =>
        'Showing the latest FitCircle content from the wellness service.',
      FitCircleDataReliability.cached =>
        'Showing your last loaded FitCircle content while the service reconnects.',
      FitCircleDataReliability.offlineFallback =>
        'Showing bundled FitCircle highlights until the wellness service returns.',
    };
  }

  FitCircleHomeSnapshot asLive() =>
      copyWith(reliability: FitCircleDataReliability.live, clearFallback: true);

  FitCircleHomeSnapshot asCached({String? reason}) => copyWith(
    reliability: FitCircleDataReliability.cached,
    fallbackReason: reason ?? fallbackReason,
  );

  FitCircleHomeSnapshot asOfflineFallback({String? reason}) => copyWith(
    reliability: FitCircleDataReliability.offlineFallback,
    fallbackReason: reason ?? fallbackReason,
  );

  FitCircleHomeSnapshot copyWith({
    String? generatedAt,
    FitCircleFocus? focus,
    List<FitCircleCollection>? collections,
    List<FitCircleClass>? classes,
    List<FitCircleGuide>? guides,
    FitCircleSafetyNote? safety,
    FitCircleDataReliability? reliability,
    String? fallbackReason,
    bool clearFallback = false,
  }) {
    return FitCircleHomeSnapshot(
      generatedAt: generatedAt ?? this.generatedAt,
      focus: focus ?? this.focus,
      collections: List<FitCircleCollection>.unmodifiable(
        collections ?? this.collections,
      ),
      classes: List<FitCircleClass>.unmodifiable(classes ?? this.classes),
      guides: List<FitCircleGuide>.unmodifiable(guides ?? this.guides),
      safety: safety ?? this.safety,
      reliability: reliability ?? this.reliability,
      fallbackReason: clearFallback
          ? null
          : (fallbackReason ?? this.fallbackReason),
    );
  }
}

class FitCircleFocus {
  final String id;
  final String label;
  final String title;
  final String summary;
  final String ctaLabel;
  final String progressLabel;

  const FitCircleFocus({
    required this.id,
    required this.label,
    required this.title,
    required this.summary,
    required this.ctaLabel,
    required this.progressLabel,
  });

  factory FitCircleFocus.fromJson(Map<String, Object?> json) {
    return FitCircleFocus(
      id: ApiJson.stringValue(json['id'], 'todays-session'),
      label: ApiJson.stringValue(json['label'], 'Today\'s session'),
      title: ApiJson.stringValue(json['title']),
      summary: ApiJson.stringValue(json['summary']),
      ctaLabel: ApiJson.stringValue(json['ctaLabel'], 'Start a session'),
      progressLabel: ApiJson.stringValue(json['progressLabel']),
    );
  }
}

class FitCircleCollection {
  final String id;
  final String title;
  final String subtitle;
  final int itemCount;
  final List<String> tags;

  const FitCircleCollection({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.itemCount,
    required this.tags,
  });

  factory FitCircleCollection.fromJson(Map<String, Object?> json) {
    return FitCircleCollection(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      subtitle: ApiJson.stringValue(json['subtitle']),
      itemCount: ApiJson.intValue(json['itemCount']),
      tags: ApiJson.stringList(json['tags']),
    );
  }
}

class FitCircleClass {
  final String id;
  final String title;
  final String host;
  final String schedule;
  final bool isLive;
  final int attendeeCount;

  const FitCircleClass({
    required this.id,
    required this.title,
    required this.host,
    required this.schedule,
    required this.isLive,
    required this.attendeeCount,
  });

  factory FitCircleClass.fromJson(Map<String, Object?> json) {
    return FitCircleClass(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      host: ApiJson.stringValue(json['host']),
      schedule: ApiJson.stringValue(json['schedule']),
      isLive: ApiJson.boolValue(json['isLive']),
      attendeeCount: ApiJson.intValue(json['attendeeCount']),
    );
  }
}

class FitCircleGuide {
  final String id;
  final String name;
  final String credential;
  final String specialty;
  final bool verified;

  const FitCircleGuide({
    required this.id,
    required this.name,
    required this.credential,
    required this.specialty,
    required this.verified,
  });

  factory FitCircleGuide.fromJson(Map<String, Object?> json) {
    return FitCircleGuide(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      credential: ApiJson.stringValue(json['credential']),
      specialty: ApiJson.stringValue(json['specialty']),
      verified: ApiJson.boolValue(json['verified']),
    );
  }
}

class FitCircleSafetyNote {
  final bool nonDiagnostic;
  final String escalationCopy;

  const FitCircleSafetyNote({
    required this.nonDiagnostic,
    required this.escalationCopy,
  });

  factory FitCircleSafetyNote.fromJson(Map<String, Object?> json) {
    return FitCircleSafetyNote(
      nonDiagnostic: ApiJson.boolValue(json['nonDiagnostic'], true),
      escalationCopy: ApiJson.stringValue(
        json['escalationCopy'],
        'FitCircle offers general exercise guidance, not medical advice. '
        'Consult a qualified professional before starting a new program, '
        'and stop exercising if you feel unwell, dizzy, or in pain.',
      ),
    );
  }
}
