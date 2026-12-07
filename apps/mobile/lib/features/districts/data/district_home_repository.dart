import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

/// Repository for a district home such as ThriveMen or FitCircle.
///
/// Live fetch uses `/districts/:id/home`, then the last cached snapshot.
/// [fetchHomeWithFallback] throws when neither is available.
class DistrictHomeRepository {
  static const String thriveMenHomePath = '/districts/thrivemen/home';
  static const String fitCircleHomePath = '/districts/fitcircle/home';

  final ApiClient _apiClient;
  final String homePath;
  final DistrictHomeCache _cache;
  final DistrictHomeSnapshot Function() _demo;

  DistrictHomeRepository(
    this._apiClient, {
    required this.homePath,
    DistrictHomeCache? cache,
    DistrictHomeSnapshot Function()? demo,
  }) : _cache = cache ?? DistrictHomeCache(),
       _demo = demo ?? demoForPath(homePath);

  /// Bundled seed for [homePath]. FitCircle is selected by path; other
  /// district homes use the ThriveMen seed.
  static DistrictHomeSnapshot Function() demoForPath(String homePath) {
    final path = homePath.toLowerCase();
    if (path.contains('fitcircle')) {
      return DistrictHomeSnapshot.fitCircleDemo;
    }
    return DistrictHomeSnapshot.thriveMenDemo;
  }

  DistrictHomeSnapshot demo() => _demo();

  String get _resolvedHomePath {
    final id = districtIdFromHomePath(homePath);
    if (id.isEmpty) {
      return homePath;
    }
    return LifeNestApiEndpoints.districtHome(id);
  }

  static String districtIdFromHomePath(String homePath) {
    final parts = homePath
        .split('/')
        .where((part) => part.trim().isNotEmpty)
        .toList(growable: false);
    if (parts.length >= 3 && parts.first == 'districts' && parts.last == 'home') {
      return Uri.decodeComponent(parts[1]);
    }
    return '';
  }

  /// Live fetch. Overridable so tests can supply data without HTTP.
  Future<DistrictHomeSnapshot> fetchHome() async {
    final response = await _apiClient.get(_resolvedHomePath);
    return DistrictHomeSnapshot.fromJson(ApiJson.map(response.body));
  }

  /// Live, then cached. Throws when neither is available.
  Future<DistrictHomeSnapshot> fetchHomeWithFallback({
    DistrictHomeSnapshot? fallback,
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
      if (fallback != null && !fallback.usesOfflineResilience) {
        return fallback;
      }
      throw StateError('District home could not be loaded.');
    }
  }
}

class DistrictHomeCache {
  DistrictHomeSnapshot? _snapshot;

  DistrictHomeSnapshot? read() {
    final snapshot = _snapshot;
    return snapshot?.asCached();
  }

  void write(DistrictHomeSnapshot snapshot) {
    _snapshot = snapshot.asLive();
  }

  void clear() {
    _snapshot = null;
  }
}

enum DistrictHomeReliability { live, cached, offlineFallback }

class DistrictHomeSnapshot {
  final String generatedAt;
  final String line;
  final DistrictHomeFocus focus;
  final List<DistrictHomeTopic> topics;
  final List<DistrictHomeRoom> rooms;
  final DistrictHomeNote note;
  final DistrictHomeReliability reliability;
  final String? fallbackReason;

  const DistrictHomeSnapshot({
    required this.generatedAt,
    required this.line,
    required this.focus,
    required this.topics,
    required this.rooms,
    required this.note,
    this.reliability = DistrictHomeReliability.live,
    this.fallbackReason,
  });

  factory DistrictHomeSnapshot.fromJson(Map<String, Object?> json) {
    return DistrictHomeSnapshot(
      generatedAt: ApiJson.stringValue(json['generatedAt']),
      line: ApiJson.stringValue(json['line']),
      focus: DistrictHomeFocus.fromJson(ApiJson.map(json['focus'])),
      topics: ApiJson.mapList(
        json['topics'],
      ).map(DistrictHomeTopic.fromJson).toList(growable: false),
      rooms: ApiJson.mapList(
        json['rooms'],
      ).map(DistrictHomeRoom.fromJson).toList(growable: false),
      note: DistrictHomeNote.fromJson(ApiJson.map(json['note'])),
    );
  }

  /// Everyday ThriveMen notes. Community and education, not care advice.
  factory DistrictHomeSnapshot.thriveMenDemo() {
    return const DistrictHomeSnapshot(
      generatedAt: '2026-12-05T00:00:00.000Z',
      line: 'Everyday notes on strength, fatherhood, and how the week feels.',
      focus: DistrictHomeFocus(
        id: 'thrivemen-week',
        kicker: 'This week',
        title: 'A steady week for strength and sleep',
        summary:
            'Short walks, shared meals, and a quiet note on how the week '
            'feels. Nothing here is a score to chase.',
        nextStep: 'Log a check-in',
      ),
      topics: [
        DistrictHomeTopic(
          id: 'topic-strength',
          kicker: 'Strength',
          title: 'Strength without the noise',
          detail: 'Simple sessions for busy weeks. Move well, then stop.',
        ),
        DistrictHomeTopic(
          id: 'topic-fatherhood',
          kicker: 'Fatherhood',
          title: 'Fatherhood, in the room',
          detail:
              'Routines, presence, and asking for help when the week is full.',
        ),
        DistrictHomeTopic(
          id: 'topic-mood',
          kicker: 'How you feel',
          title: 'Notes on mood and sleep',
          detail: 'A place to notice stress and rest, in ordinary words.',
        ),
        DistrictHomeTopic(
          id: 'topic-food',
          kicker: 'Food',
          title: 'Meals that fit the day',
          detail: 'Practical food for work and home. Not a diet plan.',
        ),
      ],
      rooms: [
        DistrictHomeRoom(
          id: 'room-saturday-strength',
          kicker: 'Saturdays',
          title: 'Saturday strength circle',
          detail: 'A shared session. No leaderboard.',
        ),
        DistrictHomeRoom(
          id: 'room-fathers-table',
          kicker: 'Conversation',
          title: 'New fathers table',
          detail: 'Stories from the week. Bring what you want to say.',
        ),
        DistrictHomeRoom(
          id: 'room-wind-down',
          kicker: 'Evenings',
          title: 'Evening wind-down',
          detail: 'Quiet hours, screens down, and a short stretch.',
        ),
      ],
      note: DistrictHomeNote(
        title: 'Community notes',
        body:
            'ThriveMen shares education and company. It does not diagnose, '
            'prescribe, or replace a conversation with a qualified '
            'professional. For urgent concerns, contact local emergency '
            'services.',
      ),
      reliability: DistrictHomeReliability.offlineFallback,
      fallbackReason: 'demo_seed',
    );
  }

  /// Everyday FitCircle notes. Training and company, not care advice.
  factory DistrictHomeSnapshot.fitCircleDemo() {
    return const DistrictHomeSnapshot(
      generatedAt: '2026-12-05T00:00:00.000Z',
      line: 'Movement, coaching, and rooms to train with other people.',
      focus: DistrictHomeFocus(
        id: 'fitcircle-today',
        kicker: 'Today',
        title: 'Move today, at your own pace',
        summary:
            'A short session you can finish. Rest counts. Log how the '
            'session felt when you are done.',
        nextStep: 'Log a check-in',
      ),
      topics: [
        DistrictHomeTopic(
          id: 'topic-easy-week',
          kicker: 'Plan',
          title: 'A week of easy sessions',
          detail: 'Three short workouts and two easy walks. Adjust as you go.',
        ),
        DistrictHomeTopic(
          id: 'topic-form',
          kicker: 'Form',
          title: 'Form, simply explained',
          detail:
              'Plain notes on squats, hinges, and carries. Stop if something '
              'hurts.',
        ),
        DistrictHomeTopic(
          id: 'topic-recovery',
          kicker: 'Recovery',
          title: 'Recovery days',
          detail: 'Sleep, easy walking, and time away from the program.',
        ),
        DistrictHomeTopic(
          id: 'topic-together',
          kicker: 'Together',
          title: 'Training with other people',
          detail: 'How a circle keeps a week honest, without a contest.',
        ),
      ],
      rooms: [
        DistrictHomeRoom(
          id: 'room-morning-mobility',
          kicker: 'Mornings',
          title: 'Morning mobility room',
          detail: 'Twenty quiet minutes. Cameras optional.',
        ),
        DistrictHomeRoom(
          id: 'room-coach-table',
          kicker: 'Coaching',
          title: 'Coach table',
          detail: 'Questions about sessions and schedules. Not care advice.',
        ),
        DistrictHomeRoom(
          id: 'room-weekend-replay',
          kicker: 'Replay',
          title: 'Weekend session replay',
          detail: 'Watch a full class, then repeat the parts that fit.',
        ),
      ],
      note: DistrictHomeNote(
        title: 'Movement notes',
        body:
            'FitCircle shares training notes and community sessions. It does '
            'not diagnose, prescribe, or replace a conversation with a '
            'qualified professional. Stop if something hurts, and contact '
            'local emergency services for urgent concerns.',
      ),
      reliability: DistrictHomeReliability.offlineFallback,
      fallbackReason: 'demo_seed',
    );
  }

  factory DistrictHomeSnapshot.demoFor(String districtId) {
    final id = districtId.toLowerCase();
    if (id.contains('fitcircle')) {
      return DistrictHomeSnapshot.fitCircleDemo();
    }
    return DistrictHomeSnapshot.thriveMenDemo();
  }

  bool get isLive => reliability == DistrictHomeReliability.live;
  bool get isCached => reliability == DistrictHomeReliability.cached;
  bool get isOfflineFallback =>
      reliability == DistrictHomeReliability.offlineFallback;
  bool get usesOfflineResilience => isCached || isOfflineFallback;

  String get resilienceLabel {
    return switch (reliability) {
      DistrictHomeReliability.live => 'Live',
      DistrictHomeReliability.cached => 'Cached',
      DistrictHomeReliability.offlineFallback => 'Offline fallback',
    };
  }

  String get resilienceDescription {
    return switch (reliability) {
      DistrictHomeReliability.live =>
        'Showing the latest notes from this district.',
      DistrictHomeReliability.cached =>
        'Showing the last loaded notes while the service reconnects.',
      DistrictHomeReliability.offlineFallback =>
        'Offline fallback. Showing bundled notes until the district home returns.',
    };
  }

  DistrictHomeSnapshot asLive() =>
      copyWith(reliability: DistrictHomeReliability.live, clearFallback: true);

  DistrictHomeSnapshot asCached({String? reason}) => copyWith(
    reliability: DistrictHomeReliability.cached,
    fallbackReason: reason ?? fallbackReason,
  );

  DistrictHomeSnapshot asOfflineFallback({String? reason}) => copyWith(
    reliability: DistrictHomeReliability.offlineFallback,
    fallbackReason: reason ?? fallbackReason,
  );

  DistrictHomeSnapshot copyWith({
    String? generatedAt,
    String? line,
    DistrictHomeFocus? focus,
    List<DistrictHomeTopic>? topics,
    List<DistrictHomeRoom>? rooms,
    DistrictHomeNote? note,
    DistrictHomeReliability? reliability,
    String? fallbackReason,
    bool clearFallback = false,
  }) {
    return DistrictHomeSnapshot(
      generatedAt: generatedAt ?? this.generatedAt,
      line: line ?? this.line,
      focus: focus ?? this.focus,
      topics: List<DistrictHomeTopic>.unmodifiable(topics ?? this.topics),
      rooms: List<DistrictHomeRoom>.unmodifiable(rooms ?? this.rooms),
      note: note ?? this.note,
      reliability: reliability ?? this.reliability,
      fallbackReason: clearFallback
          ? null
          : (fallbackReason ?? this.fallbackReason),
    );
  }
}

class DistrictHomeFocus {
  final String id;
  final String kicker;
  final String title;
  final String summary;
  final String nextStep;

  const DistrictHomeFocus({
    required this.id,
    required this.kicker,
    required this.title,
    required this.summary,
    required this.nextStep,
  });

  factory DistrictHomeFocus.fromJson(Map<String, Object?> json) {
    return DistrictHomeFocus(
      id: ApiJson.stringValue(json['id'], 'focus'),
      kicker: ApiJson.stringValue(json['kicker'], 'Today'),
      title: ApiJson.stringValue(json['title'], 'Check in'),
      summary: ApiJson.stringValue(json['summary']),
      nextStep: ApiJson.stringValue(json['nextStep'], 'Log a check-in'),
    );
  }
}

class DistrictHomeTopic {
  final String id;
  final String kicker;
  final String title;
  final String detail;

  const DistrictHomeTopic({
    required this.id,
    required this.kicker,
    required this.title,
    required this.detail,
  });

  factory DistrictHomeTopic.fromJson(Map<String, Object?> json) {
    return DistrictHomeTopic(
      id: ApiJson.stringValue(json['id']),
      kicker: ApiJson.stringValue(json['kicker']),
      title: ApiJson.stringValue(json['title']),
      detail: ApiJson.stringValue(json['detail']),
    );
  }
}

class DistrictHomeRoom {
  final String id;
  final String kicker;
  final String title;
  final String detail;

  const DistrictHomeRoom({
    required this.id,
    required this.kicker,
    required this.title,
    required this.detail,
  });

  factory DistrictHomeRoom.fromJson(Map<String, Object?> json) {
    return DistrictHomeRoom(
      id: ApiJson.stringValue(json['id']),
      kicker: ApiJson.stringValue(json['kicker']),
      title: ApiJson.stringValue(json['title']),
      detail: ApiJson.stringValue(json['detail']),
    );
  }
}

class DistrictHomeNote {
  final String title;
  final String body;

  const DistrictHomeNote({required this.title, required this.body});

  factory DistrictHomeNote.fromJson(Map<String, Object?> json) {
    return DistrictHomeNote(
      title: ApiJson.stringValue(json['title'], 'Community notes'),
      body: ApiJson.stringValue(
        json['body'],
        'These notes are education and company. They do not diagnose, '
            'prescribe, or replace a conversation with a qualified '
            'professional.',
      ),
    );
  }
}
