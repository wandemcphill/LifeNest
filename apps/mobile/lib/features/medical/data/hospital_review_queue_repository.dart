import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class HospitalReviewRecord {
  const HospitalReviewRecord({required this.id, required this.status});

  final String id;
  final String status;

  /// Submitted and in-review rows from the hospital list. Missing status is not pending.
  bool get isPending {
    return switch (status.trim().toLowerCase()) {
      'submitted' || 'in_review' => true,
      _ => false,
    };
  }

  factory HospitalReviewRecord.fromJson(Map<String, Object?> json) {
    final verificationStatus = ApiJson.stringValue(
      json['verificationStatus'],
    ).trim();
    final status = ApiJson.stringValue(json['status']).trim();
    return HospitalReviewRecord(
      id: ApiJson.stringValue(json['id']).trim(),
      status: verificationStatus.isNotEmpty ? verificationStatus : status,
    );
  }
}

/// Reads `GET /medical/hospitals`. Does not call approve, reject, or suspend.
class HospitalReviewQueueRepository {
  HospitalReviewQueueRepository(this.client);

  final ApiClient? client;

  Future<List<HospitalReviewRecord>> list() async {
    final api = client;
    if (api == null) {
      throw StateError('Hospital reviews are unavailable.');
    }
    final response = await api.get(LifeNestApiEndpoints.medicalHospitals);
    return _records(response.body)
        .map(HospitalReviewRecord.fromJson)
        .where((item) => item.id.isNotEmpty)
        .toList(growable: false);
  }
}

List<Map<String, Object?>> _records(Object? body) {
  if (body is List) {
    return ApiJson.mapList(body);
  }
  final map = ApiJson.map(body);
  for (final key in const ['hospitals', 'items', 'data']) {
    if (map[key] is List) {
      return ApiJson.mapList(map[key]);
    }
  }
  return const <Map<String, Object?>>[];
}
