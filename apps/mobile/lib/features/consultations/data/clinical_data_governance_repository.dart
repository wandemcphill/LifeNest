import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

/// A data-subject request the patient has filed: export a copy of their
/// clinical record, or request its deletion. Mirrors
/// ConsultationClinicalDataGovernanceRequest (consultation.service.ts).
class ClinicalDataGovernanceRequest {
  const ClinicalDataGovernanceRequest({
    required this.id,
    required this.requestType,
    required this.status,
    required this.reason,
    required this.createdAt,
  });

  final String id;
  final String requestType; // 'export' | 'delete'
  final String status;
  final String reason;
  final String createdAt;

  factory ClinicalDataGovernanceRequest.fromJson(Map<String, Object?> json) {
    return ClinicalDataGovernanceRequest(
      id: ApiJson.stringValue(json['id']),
      requestType: ApiJson.stringValue(json['requestType']),
      status: ApiJson.stringValue(json['status'], 'pending_review'),
      reason: ApiJson.stringValue(json['reason']),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }
}

/// Patient-facing data-subject rights: request an export or deletion of your
/// own clinical record, and check the status of a request you already filed.
/// The backend authorizes the patient themselves, a guardian acting for a
/// dependent, or an operator with an explicit access reason — this repository
/// only covers the patient's own requests.
class ClinicalDataGovernanceRepository {
  const ClinicalDataGovernanceRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<ClinicalDataGovernanceRequest> requestExport(
    String patientId, {
    String? reason,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.consultationPatientExportRequests(patientId),
      body: {if (reason != null && reason.isNotEmpty) 'reason': reason},
    );
    return ClinicalDataGovernanceRequest.fromJson(ApiJson.map(response.body));
  }

  Future<ClinicalDataGovernanceRequest> requestDeletion(
    String patientId, {
    String? reason,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.consultationPatientDeletionRequests(patientId),
      body: {if (reason != null && reason.isNotEmpty) 'reason': reason},
    );
    return ClinicalDataGovernanceRequest.fromJson(ApiJson.map(response.body));
  }

  Future<List<ClinicalDataGovernanceRequest>> listRequests(
    String patientId,
  ) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.consultationPatientGovernanceRequests(patientId),
    );
    return _parseList(response.body);
  }

  List<ClinicalDataGovernanceRequest> _parseList(Object? body) {
    if (body is List) {
      return body
          .map((item) => ClinicalDataGovernanceRequest.fromJson(ApiJson.map(item)))
          .toList(growable: false);
    }
    final map = ApiJson.map(body);
    final data = map['data'] ?? map['requests'];
    return ApiJson.mapList(data)
        .map(ClinicalDataGovernanceRequest.fromJson)
        .toList(growable: false);
  }
}
