import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class MemberReportResult {
  const MemberReportResult({required this.caseCreated, this.caseId});

  final bool caseCreated;
  final String? caseId;

  factory MemberReportResult.fromJson(Map<String, Object?> json) {
    final caseRecord = ApiJson.optionalMap(json['case']);
    final caseId = caseRecord == null
        ? null
        : ApiJson.optionalString(caseRecord['id']);
    return MemberReportResult(
      caseCreated: ApiJson.boolValue(json['caseCreated']),
      caseId: caseId,
    );
  }
}

/// Member reports post to moderation analyze. That call creates a case only
/// when the service marks the content for human review.
class MemberReportRepository {
  MemberReportRepository(this.client);

  final ApiClient client;

  Future<MemberReportResult> submit({
    required String details,
    String? target,
  }) async {
    final targetLine = target?.trim() ?? '';
    final content = targetLine.isEmpty
        ? 'Member report\n$details'
        : 'Member report\nTarget: $targetLine\n$details';
    final response = await client.post(
      LifeNestApiEndpoints.moderationAnalyze,
      body: {'content': content},
    );
    return MemberReportResult.fromJson(ApiJson.map(response.body));
  }
}
