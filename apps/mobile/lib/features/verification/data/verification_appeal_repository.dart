import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class VerificationAppealRecord {
  const VerificationAppealRecord({
    required this.id,
    required this.status,
    required this.subjectType,
    this.credentialType = '',
  });

  final String id;
  final String status;
  final String subjectType;
  final String credentialType;

  /// States that still need an operator decision on the review list.
  bool get isPendingReview {
    return switch (status.trim().toLowerCase()) {
      'pending' || 'submitted' || 'in_review' => true,
      _ => false,
    };
  }

  factory VerificationAppealRecord.fromJson(Map<String, Object?> json) {
    return VerificationAppealRecord(
      id: ApiJson.stringValue(json['id']).trim(),
      status: ApiJson.stringValue(json['status']).trim(),
      subjectType: ApiJson.stringValue(json['subjectType']).trim(),
      credentialType: ApiJson.stringValue(json['credentialType']).trim(),
    );
  }
}

/// Member follow-up for a verification id. Does not call reviewer resubmit.
class VerificationAppealRepository {
  VerificationAppealRepository(this.client);

  final ApiClient? client;

  Future<List<VerificationAppealRecord>> listMine() async {
    final api = client;
    if (api == null) {
      throw StateError('Verification requests are unavailable.');
    }
    final response = await api.get(LifeNestApiEndpoints.verificationMine);
    return _appealRecords(response.body);
  }

  Future<VerificationAppealRecord?> findMine(String appealId) async {
    final id = appealId.trim();
    if (id.isEmpty) {
      return null;
    }
    for (final record in await listMine()) {
      if (record.id == id) {
        return record;
      }
    }
    return null;
  }

  /// Admin and moderator review list from `GET /verification`.
  /// Does not call approve, reject, or resubmit.
  Future<List<VerificationAppealRecord>> listReviewQueue() async {
    final api = client;
    if (api == null) {
      throw StateError('Verification requests are unavailable.');
    }
    final response = await api.get(LifeNestApiRoutes.verification);
    return _appealRecords(response.body);
  }

  Future<VerificationAppealRecord> submitFollowUp({
    required String appealId,
    required String note,
    required String subjectType,
    required String credentialType,
  }) async {
    final api = client;
    if (api == null) {
      throw StateError('Verification requests are unavailable.');
    }
    final subject = subjectType.trim();
    final credential = credentialType.trim();
    if (subject.isEmpty || credential.isEmpty) {
      throw StateError('A follow-up needs the original subject and credential.');
    }
    final response = await api.post(
      LifeNestApiEndpoints.verificationRequests,
      body: {
        'subjectType': subject,
        'credentialType': credential,
        'evidence': {'note': note.trim(), 'appealFor': appealId.trim()},
      },
    );
    return VerificationAppealRecord.fromJson(ApiJson.map(response.body));
  }
}

List<VerificationAppealRecord> _appealRecords(Object? body) {
  final map = ApiJson.map(body);
  final records = body is List
      ? ApiJson.mapList(body)
      : ApiJson.mapList(
          map['requests'] ??
              map['items'] ??
              map['data'] ??
              map['verifications'],
        );
  return records
      .map(VerificationAppealRecord.fromJson)
      .where((item) => item.id.isNotEmpty)
      .toList(growable: false);
}
