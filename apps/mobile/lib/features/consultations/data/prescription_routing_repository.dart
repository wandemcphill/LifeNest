import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

/// A prescription as the prescribing clinician sees it while deciding whether to
/// route it to a pharmacy. Mirrors the fields ConsultationPrescription returns
/// that this flow needs — enough to identify the medicine and its lifecycle
/// stage, not the full clinical record.
class RoutablePrescription {
  const RoutablePrescription({
    required this.id,
    required this.status,
    required this.patientId,
    required this.medicines,
    this.pharmacyId,
  });

  final String id;
  final String status;
  final String patientId;
  final List<String> medicines;
  final String? pharmacyId;

  /// Ready to route once a clinician has approved/issued it and it has not yet
  /// been sent onward to a pharmacy.
  bool get isRoutable =>
      (status == 'approved' || status == 'issued') &&
      (pharmacyId == null || pharmacyId!.isEmpty);

  factory RoutablePrescription.fromJson(Map<String, Object?> json) {
    final items = ApiJson.mapList(json['items'])
        .map((item) => ApiJson.stringValue(item['medicineName']))
        .where((name) => name.isNotEmpty)
        .toList(growable: false);
    final pharmacyId = ApiJson.optionalString(json['pharmacyId']);
    return RoutablePrescription(
      id: ApiJson.stringValue(json['id']),
      status: ApiJson.stringValue(json['status'], 'pending_review'),
      patientId: ApiJson.stringValue(json['patientId']),
      medicines: items,
      pharmacyId: pharmacyId,
    );
  }
}

/// Clinician-facing repository for the tail of the prescription lifecycle: list
/// the prescriptions written on a consultation and route one to a pharmacy. This
/// is the upstream half of dispensing — it populates the pharmacy's queue.
class PrescriptionRoutingRepository {
  const PrescriptionRoutingRepository(this._apiClient);

  final ApiClient _apiClient;

  /// The prescriptions attached to a consultation. The backend scopes this to
  /// the patient/clinician who owns the consultation.
  Future<List<RoutablePrescription>> listForConsultation(String consultationId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.consultationPrescriptions(consultationId),
    );
    return _parseList(response.body);
  }

  /// Route a prescription to a pharmacy organization. Only the prescribing
  /// clinician (or their clinic) may do this; the backend enforces that.
  Future<RoutablePrescription> sendToPharmacy(
    String prescriptionId, {
    required String pharmacyId,
    String? reason,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.consultationPrescriptionSendToPharmacy(prescriptionId),
      body: <String, Object?>{
        'pharmacyId': pharmacyId,
        if (reason != null && reason.isNotEmpty) 'reason': reason,
      },
    );
    final body = ApiJson.map(response.body);
    final data = ApiJson.optionalMap(body['data']) ?? body;
    return RoutablePrescription.fromJson(data);
  }

  List<RoutablePrescription> _parseList(Object? body) {
    // The list endpoint may return a bare array or an envelope ({ data: [...] }).
    if (body is List) {
      return body
          .whereType<Object?>()
          .map((item) => RoutablePrescription.fromJson(ApiJson.map(item)))
          .toList(growable: false);
    }
    final map = ApiJson.map(body);
    final data = map['data'] ?? map['prescriptions'];
    return ApiJson.mapList(data)
        .map(RoutablePrescription.fromJson)
        .toList(growable: false);
  }
}
