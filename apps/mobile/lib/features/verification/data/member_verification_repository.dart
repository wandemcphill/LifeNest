import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class MemberVerificationIntake {
  const MemberVerificationIntake({
    required this.id,
    required this.status,
    required this.subjectType,
  });

  final String id;
  final String status;
  final String subjectType;

  factory MemberVerificationIntake.fromJson(Map<String, Object?> json) {
    return MemberVerificationIntake(
      id: ApiJson.stringValue(json['id']),
      status: ApiJson.stringValue(json['status']),
      subjectType: ApiJson.stringValue(json['subjectType']),
    );
  }
}

/// Member intake only. Posts a submitted request and does not call the
/// license or facility endpoints that approve credentials.
class MemberVerificationRepository {
  MemberVerificationRepository(this.client);

  final ApiClient client;

  Future<MemberVerificationIntake> submitIntake({
    required String note,
    String? subjectId,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.verificationRequests,
      body: {
        'subjectType': 'creator',
        'credentialType': 'identity_document',
        if (subjectId != null && subjectId.trim().isNotEmpty)
          'subjectId': subjectId.trim(),
        'evidence': {'note': note},
      },
    );
    return MemberVerificationIntake.fromJson(ApiJson.map(response.body));
  }
}
