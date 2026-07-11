import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class ModerationRepository {
  final ApiClient _apiClient;

  const ModerationRepository(this._apiClient);

  Future<List<ModerationCase>> listCases({String? status}) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.moderationCases,
      queryParameters: status == null ? null : {'status': status},
    );

    return ApiJson.mapList(
      response.body,
    ).map(ModerationCase.fromJson).toList(growable: false);
  }

  Future<ModerationCase> getCase(String caseId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.moderationCase(caseId),
    );

    return ModerationCase.fromJson(ApiJson.map(response.body));
  }

  Future<ModerationReportResult> reportContent(
    ModerationReportCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.moderationReports,
      body: command.toJson(),
    );

    return ModerationReportResult.fromJson(ApiJson.map(response.body));
  }
}

class ModerationReportCommand {
  final String reason;
  final String? content;
  final String? targetId;
  final String? targetType;

  const ModerationReportCommand({
    required this.reason,
    this.content,
    this.targetId,
    this.targetType,
  });

  Map<String, Object?> toJson() {
    return {
      'reason': reason,
      if (content != null) 'content': content,
      if (targetId != null) 'targetId': targetId,
      if (targetType != null) 'targetType': targetType,
    };
  }
}

class ModerationReportResult {
  final bool caseCreated;
  final String severity;
  final bool escalationRequired;
  final String publicGuidance;
  final String? moderationCaseId;

  const ModerationReportResult({
    required this.caseCreated,
    required this.severity,
    required this.escalationRequired,
    required this.publicGuidance,
    this.moderationCaseId,
  });

  factory ModerationReportResult.fromJson(Map<String, Object?> json) {
    final caseJson = ApiJson.optionalMap(json['case']);

    return ModerationReportResult(
      caseCreated: ApiJson.boolValue(json['caseCreated']),
      severity: ApiJson.stringValue(json['severity']),
      escalationRequired: ApiJson.boolValue(json['escalationRequired']),
      publicGuidance: ApiJson.stringValue(json['publicGuidance']),
      moderationCaseId: caseJson == null
          ? null
          : ApiJson.stringValue(caseJson['id']),
    );
  }
}

class ModerationCase {
  final String id;
  final String type;
  final String status;
  final String source;
  final String severity;
  final String content;
  final bool escalationRequired;
  final String escalationStatus;
  final bool humanReviewRequired;
  final bool amplificationLocked;
  final int version;
  final String createdAt;
  final String updatedAt;
  final String? resolvedAt;

  const ModerationCase({
    required this.id,
    required this.type,
    required this.status,
    required this.source,
    required this.severity,
    required this.content,
    required this.escalationRequired,
    required this.escalationStatus,
    required this.humanReviewRequired,
    required this.amplificationLocked,
    required this.version,
    required this.createdAt,
    required this.updatedAt,
    this.resolvedAt,
  });

  factory ModerationCase.fromJson(Map<String, Object?> json) {
    return ModerationCase(
      id: ApiJson.stringValue(json['id']),
      type: ApiJson.stringValue(json['type']),
      status: ApiJson.stringValue(json['status']),
      source: ApiJson.stringValue(json['source']),
      severity: ApiJson.stringValue(json['severity']),
      content: ApiJson.stringValue(json['content']),
      escalationRequired: ApiJson.boolValue(json['escalationRequired']),
      escalationStatus: ApiJson.stringValue(json['escalationStatus']),
      humanReviewRequired: ApiJson.boolValue(json['humanReviewRequired']),
      amplificationLocked: ApiJson.boolValue(json['amplificationLocked']),
      version: ApiJson.intValue(json['version'], 1),
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
      resolvedAt: json['resolvedAt'] == null
          ? null
          : ApiJson.stringValue(json['resolvedAt']),
    );
  }
}
