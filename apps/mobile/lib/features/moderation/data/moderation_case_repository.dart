import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class ModerationCaseSummary {
  const ModerationCaseSummary({
    required this.id,
    required this.type,
    required this.status,
    required this.severity,
    required this.escalationStatus,
    required this.escalationRequired,
    required this.safeResponseRequired,
    required this.updatedAt,
    required this.history,
  });

  final String id;
  final String type;
  final String status;
  final String severity;
  final String escalationStatus;
  final bool escalationRequired;
  final bool safeResponseRequired;
  final String updatedAt;
  final List<String> history;

  bool get isOpenQueue => status.trim().toLowerCase() == 'open';

  factory ModerationCaseSummary.fromJson(Map<String, Object?> json) {
    final history = <String>[];
    for (final entry in ApiJson.mapList(json['history'])) {
      final status = ApiJson.stringValue(entry['status']).trim();
      if (status.isNotEmpty) {
        history.add(status);
      }
    }
    return ModerationCaseSummary(
      id: ApiJson.stringValue(json['id']).trim(),
      type: ApiJson.stringValue(json['type']).trim(),
      status: ApiJson.stringValue(json['status']).trim(),
      severity: ApiJson.stringValue(json['severity']).trim(),
      escalationStatus: ApiJson.stringValue(json['escalationStatus']).trim(),
      escalationRequired: ApiJson.boolValue(json['escalationRequired']),
      safeResponseRequired: ApiJson.boolValue(json['safeResponseRequired']),
      updatedAt: ApiJson.stringValue(json['updatedAt']).trim(),
      history: List<String>.unmodifiable(history),
    );
  }
}

class ModerationCaseRepository {
  ModerationCaseRepository(this.client);

  final ApiClient? client;

  Future<List<ModerationCaseSummary>> list({String? status}) async {
    final api = client;
    if (api == null) {
      throw StateError('Moderation cases are unavailable.');
    }
    final filter = status?.trim();
    final response = await api.get(
      LifeNestApiEndpoints.moderationCases,
      queryParameters: filter == null || filter.isEmpty
          ? null
          : <String, Object?>{'status': filter},
    );
    return _records(response.body)
        .map(ModerationCaseSummary.fromJson)
        .where((item) => item.id.isNotEmpty)
        .toList(growable: false);
  }

  Future<ModerationCaseSummary?> find(String caseId) async {
    final id = caseId.trim();
    if (id.isEmpty) {
      return null;
    }
    for (final item in await list()) {
      if (item.id == id) {
        return item;
      }
    }
    return null;
  }
}

List<Map<String, Object?>> _records(Object? body) {
  if (body is List) {
    return ApiJson.mapList(body);
  }
  final map = ApiJson.map(body);
  for (final key in const ['cases', 'items', 'data']) {
    if (map[key] is List) {
      return ApiJson.mapList(map[key]);
    }
  }
  return const <Map<String, Object?>>[];
}
