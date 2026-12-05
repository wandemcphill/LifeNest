import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class AnalyticsRepository {
  const AnalyticsRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<AnalyticsReport> report({
    String? district,
    String? creatorId,
    String? since,
    String? until,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.analyticsReport,
      queryParameters: {
        'district': _blankToNull(district),
        'creatorId': _blankToNull(creatorId),
        'since': _blankToNull(since),
        'until': _blankToNull(until),
      },
    );
    return AnalyticsReport.fromJson(ApiJson.map(response.body));
  }

  Future<CreatorInsights> creatorInsights(String creatorId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.analyticsCreator(creatorId),
    );
    return CreatorInsights.fromJson(ApiJson.map(response.body));
  }

  Future<List<AnalyticsActiveEntity>> activeRooms({
    String? district,
    int? limit,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.analyticsActiveRooms,
      queryParameters: {
        'district': _blankToNull(district),
        'limit': limit,
      },
    );
    return AnalyticsActiveEntity.listFrom(response.body);
  }

  Future<List<AnalyticsActiveEntity>> activeReplays({
    String? district,
    int? limit,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.analyticsActiveReplays,
      queryParameters: {
        'district': _blankToNull(district),
        'limit': limit,
      },
    );
    return AnalyticsActiveEntity.listFrom(response.body);
  }
}

String? _blankToNull(String? value) {
  final trimmed = value?.trim() ?? '';
  return trimmed.isEmpty ? null : trimmed;
}

class AnalyticsReport {
  const AnalyticsReport({
    required this.present,
    required this.generatedAt,
    required this.totals,
    required this.engagement,
    required this.retention,
  });

  final bool present;
  final String generatedAt;
  final Map<String, num> totals;
  final Map<String, num> engagement;
  final Map<String, num> retention;

  factory AnalyticsReport.fromJson(Map<String, Object?> json) {
    final present =
        json.containsKey('generatedAt') ||
        json.containsKey('totals') ||
        json.containsKey('engagement') ||
        json.containsKey('retention') ||
        json.containsKey('continuity');
    return AnalyticsReport(
      present: present,
      generatedAt: ApiJson.stringValue(json['generatedAt']).trim(),
      totals: _numericMap(json['totals']),
      engagement: _numericMap(json['engagement']),
      retention: _numericMap(json['retention']),
    );
  }
}

class CreatorInsights {
  const CreatorInsights({
    required this.present,
    required this.creatorId,
    required this.metrics,
    required this.topRooms,
    required this.topReplays,
  });

  final bool present;
  final String creatorId;
  final Map<String, num> metrics;
  final List<AnalyticsActiveEntity> topRooms;
  final List<AnalyticsActiveEntity> topReplays;

  factory CreatorInsights.fromJson(Map<String, Object?> json) {
    const metricKeys = <String>[
      'activeSubscribers',
      'uniqueAudience',
      'replayViews',
      'replayCompletionRate',
      'livestreamAttendance',
      'averageWatchTimeMinutes',
      'retentionRate',
      'trackedEvents',
    ];
    final metrics = <String, num>{};
    for (final key in metricKeys) {
      final value = json[key];
      if (value is num) {
        metrics[key] = value;
      }
    }
    final present = json.containsKey('creatorId') || metrics.isNotEmpty;
    return CreatorInsights(
      present: present,
      creatorId: ApiJson.stringValue(json['creatorId']).trim(),
      metrics: Map<String, num>.unmodifiable(metrics),
      topRooms: AnalyticsActiveEntity.listFrom(json['topRooms']),
      topReplays: AnalyticsActiveEntity.listFrom(json['topReplays']),
    );
  }
}

class AnalyticsActiveEntity {
  const AnalyticsActiveEntity({
    required this.id,
    required this.type,
    required this.title,
    required this.score,
    required this.metrics,
    required this.lastActivityAt,
  });

  final String id;
  final String type;
  final String title;
  final num? score;
  final Map<String, num> metrics;
  final String lastActivityAt;

  static List<AnalyticsActiveEntity> listFrom(Object? body) {
    final records = body is List
        ? ApiJson.mapList(body)
        : ApiJson.mapList(
            ApiJson.map(body)['items'] ?? ApiJson.map(body)['results'],
          );
    return List<AnalyticsActiveEntity>.unmodifiable(
      records
          .map(AnalyticsActiveEntity.fromJson)
          .where((item) => item.id.isNotEmpty || item.title.isNotEmpty),
    );
  }

  factory AnalyticsActiveEntity.fromJson(Map<String, Object?> json) {
    final score = json['score'];
    return AnalyticsActiveEntity(
      id: ApiJson.stringValue(json['id']).trim(),
      type: ApiJson.stringValue(json['type']).trim(),
      title: ApiJson.stringValue(json['title']).trim(),
      score: score is num ? score : null,
      metrics: _numericMap(json['metrics']),
      lastActivityAt: ApiJson.stringValue(json['lastActivityAt']).trim(),
    );
  }
}

Map<String, num> _numericMap(Object? value) {
  final source = ApiJson.map(value);
  final numbers = <String, num>{};
  source.forEach((key, item) {
    if (item is num) {
      numbers[key] = item;
    }
  });
  return Map<String, num>.unmodifiable(numbers);
}
