import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

/// Repository for the unrestricted NextGen district home.
///
/// Live data comes from `GET /districts/nextgen/home`. Offline fallback is
/// labeled and does not record parent or guardian consent.
class NextGenRepository {
  static const String homePath = '/districts/nextgen/home';

  final ApiClient _apiClient;
  final NextGenHomeCache _cache;

  NextGenRepository(this._apiClient, {NextGenHomeCache? cache})
    : _cache = cache ?? NextGenHomeCache();

  Future<NextGenHomeSnapshot> fetchHome() async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.districtHome('nextgen'),
    );
    return NextGenHomeSnapshot.fromJson(ApiJson.map(response.body));
  }

  Future<NextGenHomeSnapshot> fetchHomeWithFallback({
    NextGenHomeSnapshot? fallback,
  }) async {
    try {
      final snapshot = await fetchHome();
      _cache.write(snapshot);
      return snapshot;
    } catch (error) {
      final cached = _cache.read();
      if (cached != null) {
        return cached.asCached(reason: 'repository_unavailable');
      }
      if (fallback != null && fallback.reliability == NextGenDataReliability.cached) {
        return fallback;
      }
      throw StateError('NextGen home could not be loaded.');
    }
  }
}

class NextGenHomeCache {
  NextGenHomeSnapshot? _snapshot;

  NextGenHomeSnapshot? read() {
    final snapshot = _snapshot;
    return snapshot?.asCached();
  }

  void write(NextGenHomeSnapshot snapshot) {
    _snapshot = snapshot.asLive();
  }

  void clear() {
    _snapshot = null;
  }
}

enum NextGenDataReliability { live, cached, offlineFallback }

class NextGenHomeSnapshot {
  final String generatedAt;
  final bool consentGranted;
  final NextGenGate gate;
  final List<NextGenPreviewItem> previews;
  final List<NextGenCollection> collections;
  final List<NextGenGuide> guides;
  final NextGenSafetyNote safety;
  final NextGenDataReliability reliability;
  final String? fallbackReason;

  const NextGenHomeSnapshot({
    required this.generatedAt,
    required this.consentGranted,
    required this.gate,
    required this.previews,
    required this.collections,
    required this.guides,
    required this.safety,
    this.reliability = NextGenDataReliability.live,
    this.fallbackReason,
  });

  factory NextGenHomeSnapshot.fromJson(Map<String, Object?> json) {
    return NextGenHomeSnapshot(
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      consentGranted: ApiJson.boolValue(json['consentGranted']),
      gate: NextGenGate.fromJson(ApiJson.map(json['gate'])),
      previews: ApiJson.mapList(
        json['previews'],
      ).map(NextGenPreviewItem.fromJson).toList(growable: false),
      collections: ApiJson.mapList(
        json['collections'],
      ).map(NextGenCollection.fromJson).toList(growable: false),
      guides: ApiJson.mapList(
        json['guides'],
      ).map(NextGenGuide.fromJson).toList(growable: false),
      safety: NextGenSafetyNote.fromJson(ApiJson.map(json['safety'])),
    );
  }

  factory NextGenHomeSnapshot.demo() {
    return const NextGenHomeSnapshot(
      generatedAt: '2026-06-06T00:00:00.000Z',
      consentGranted: false,
      gate: NextGenGate(
        title: 'Parent settings',
        subtitle: 'Parent or guardian review is optional',
        explanation:
            'NextGen education is open. A parent or guardian can review '
            'lessons, and that review does not lock collections or guides.',
        ctaLabel: 'Parent settings',
      ),
      previews: [
        NextGenPreviewItem(
          id: 'preview-learning',
          title: 'Guided learning',
          summary:
              'Short, age-aware lessons prepared for review with families and '
              'trusted experts.',
          iconName: 'school',
        ),
        NextGenPreviewItem(
          id: 'preview-wellbeing',
          title: 'Wellbeing basics',
          summary:
              'Calm routines, confidence skills, and help-seeking reminders.',
          iconName: 'shield',
        ),
        NextGenPreviewItem(
          id: 'preview-family',
          title: 'Family-supported access',
          summary:
              'Families can review lessons with young people. Access stays open.',
          iconName: 'family',
        ),
      ],
      collections: [
        NextGenCollection(
          id: 'collection-puberty',
          title: 'Puberty education basics',
          subtitle:
              'Body changes, boundaries, hygiene, and when to ask a trusted adult.',
          itemCount: 8,
          tags: ['education', 'body-literacy'],
        ),
        NextGenCollection(
          id: 'collection-wellbeing',
          title: 'Wellbeing and confidence',
          subtitle:
              'Mood, friendships, online choices, sleep, and asking for help.',
          itemCount: 10,
          tags: ['wellbeing', 'confidence'],
        ),
        NextGenCollection(
          id: 'collection-study-stress',
          title: 'Study and stress support',
          subtitle:
              'Planning, exam pressure, focus breaks, and healthy routines.',
          itemCount: 7,
          tags: ['study', 'stress'],
        ),
      ],
      guides: [
        NextGenGuide(
          id: 'guide-youth-counsellor',
          name: 'Youth wellbeing educator',
          role: 'Expert-guided learning',
          summary: 'Reviews lessons for age-appropriate support language.',
        ),
        NextGenGuide(
          id: 'guide-family-nurse',
          name: 'Family health nurse',
          role: 'Body literacy education',
          summary:
              'Keeps health education simple, practical, and non-diagnostic.',
        ),
      ],
      safety: NextGenSafetyNote(
        copy:
            'NextGen shares education only. It does not diagnose, prescribe, '
            'or replace a trusted adult, clinician, counsellor, or emergency help.',
      ),
      reliability: NextGenDataReliability.offlineFallback,
      fallbackReason: 'demo_seed',
    );
  }

  bool get isLive => reliability == NextGenDataReliability.live;
  bool get isCached => reliability == NextGenDataReliability.cached;
  bool get isOfflineFallback =>
      reliability == NextGenDataReliability.offlineFallback;
  bool get usesOfflineResilience => isCached || isOfflineFallback;

  String get resilienceLabel {
    return switch (reliability) {
      NextGenDataReliability.live => 'Live',
      NextGenDataReliability.cached => 'Cached',
      NextGenDataReliability.offlineFallback => 'Offline fallback',
    };
  }

  String get resilienceDescription {
    return switch (reliability) {
      NextGenDataReliability.live => 'Showing the latest NextGen education.',
      NextGenDataReliability.cached =>
        'Showing the last loaded NextGen education while reconnecting.',
      NextGenDataReliability.offlineFallback =>
        'Offline fallback. Showing bundled NextGen education until the district home returns. Consent is not recorded on this copy.',
    };
  }

  NextGenHomeSnapshot asLive() =>
      copyWith(reliability: NextGenDataReliability.live, clearFallback: true);

  NextGenHomeSnapshot asCached({String? reason}) => copyWith(
    reliability: NextGenDataReliability.cached,
    fallbackReason: reason ?? fallbackReason,
  );

  NextGenHomeSnapshot asOfflineFallback({String? reason}) => copyWith(
    consentGranted: false,
    reliability: NextGenDataReliability.offlineFallback,
    fallbackReason: reason ?? fallbackReason,
  );

  NextGenHomeSnapshot copyWith({
    String? generatedAt,
    bool? consentGranted,
    NextGenGate? gate,
    List<NextGenPreviewItem>? previews,
    List<NextGenCollection>? collections,
    List<NextGenGuide>? guides,
    NextGenSafetyNote? safety,
    NextGenDataReliability? reliability,
    String? fallbackReason,
    bool clearFallback = false,
  }) {
    return NextGenHomeSnapshot(
      generatedAt: generatedAt ?? this.generatedAt,
      consentGranted: consentGranted ?? this.consentGranted,
      gate: gate ?? this.gate,
      previews: List<NextGenPreviewItem>.unmodifiable(
        previews ?? this.previews,
      ),
      collections: List<NextGenCollection>.unmodifiable(
        collections ?? this.collections,
      ),
      guides: List<NextGenGuide>.unmodifiable(guides ?? this.guides),
      safety: safety ?? this.safety,
      reliability: reliability ?? this.reliability,
      fallbackReason: clearFallback
          ? null
          : (fallbackReason ?? this.fallbackReason),
    );
  }
}

class NextGenGate {
  final String title;
  final String subtitle;
  final String explanation;
  final String ctaLabel;

  const NextGenGate({
    required this.title,
    required this.subtitle,
    required this.explanation,
    required this.ctaLabel,
  });

  factory NextGenGate.fromJson(Map<String, Object?> json) {
    return NextGenGate(
      title: ApiJson.stringValue(json['title'], 'Parent settings'),
      subtitle: ApiJson.stringValue(
        json['subtitle'],
        'Parent or guardian review is optional',
      ),
      explanation: ApiJson.stringValue(
        json['explanation'],
        'NextGen education stays open. Parent or guardian settings do not '
        'lock collections.',
      ),
      ctaLabel: ApiJson.stringValue(json['ctaLabel'], 'Parent settings'),
    );
  }
}

class NextGenPreviewItem {
  final String id;
  final String title;
  final String summary;
  final String iconName;

  const NextGenPreviewItem({
    required this.id,
    required this.title,
    required this.summary,
    required this.iconName,
  });

  factory NextGenPreviewItem.fromJson(Map<String, Object?> json) {
    return NextGenPreviewItem(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      summary: ApiJson.stringValue(json['summary']),
      iconName: ApiJson.stringValue(json['iconName'], 'school'),
    );
  }
}

class NextGenCollection {
  final String id;
  final String title;
  final String subtitle;
  final int itemCount;
  final List<String> tags;

  const NextGenCollection({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.itemCount,
    required this.tags,
  });

  factory NextGenCollection.fromJson(Map<String, Object?> json) {
    return NextGenCollection(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      subtitle: ApiJson.stringValue(json['subtitle']),
      itemCount: ApiJson.intValue(json['itemCount']),
      tags: ApiJson.stringList(json['tags']),
    );
  }
}

class NextGenGuide {
  final String id;
  final String name;
  final String role;
  final String summary;

  const NextGenGuide({
    required this.id,
    required this.name,
    required this.role,
    required this.summary,
  });

  factory NextGenGuide.fromJson(Map<String, Object?> json) {
    return NextGenGuide(
      id: ApiJson.stringValue(json['id']),
      name: ApiJson.stringValue(json['name']),
      role: ApiJson.stringValue(json['role']),
      summary: ApiJson.stringValue(json['summary']),
    );
  }
}

class NextGenSafetyNote {
  final String copy;

  const NextGenSafetyNote({required this.copy});

  factory NextGenSafetyNote.fromJson(Map<String, Object?> json) {
    return NextGenSafetyNote(
      copy: ApiJson.stringValue(
        json['copy'],
        'NextGen shares education only and does not replace trusted adults, '
        'clinicians, counsellors, or emergency support.',
      ),
    );
  }
}
