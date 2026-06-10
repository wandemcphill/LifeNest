import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class ConsultationBookingRequest {
  const ConsultationBookingRequest({
    required this.patientId,
    required this.professionalId,
    required this.reason,
    required this.scheduledAt,
    required this.amount,
    required this.currency,
    this.metadata = const <String, Object?>{},
  });

  final String patientId;
  final String professionalId;
  final String reason;
  final String scheduledAt;
  final double amount;
  final String currency;
  final Map<String, Object?> metadata;

  Map<String, Object?> toJson() {
    return <String, Object?>{
      'patientId': patientId,
      'professionalId': professionalId,
      'reason': reason,
      'scheduledAt': scheduledAt,
      'amount': amount,
      'currency': currency,
      if (metadata.isNotEmpty) 'metadata': metadata,
    };
  }
}

class ConsultationBooking {
  const ConsultationBooking({
    required this.id,
    required this.patientId,
    required this.professionalId,
    required this.status,
    required this.amount,
    required this.currency,
    required this.scheduledAt,
    this.reason,
  });

  final String id;
  final String patientId;
  final String professionalId;
  final String status;
  final double amount;
  final String currency;
  final String scheduledAt;
  final String? reason;

  factory ConsultationBooking.fromJson(Map<String, Object?> json) {
    return ConsultationBooking(
      id: ApiJson.stringValue(json['id']),
      patientId: ApiJson.stringValue(json['patientId']),
      professionalId: ApiJson.stringValue(json['professionalId']),
      status: ApiJson.stringValue(json['status'], 'pending'),
      amount: ApiJson.doubleValue(json['amount']),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      scheduledAt: ApiJson.stringValue(
        json['scheduledAt'] ?? json['scheduledFor'],
      ),
      reason: ApiJson.optionalString(json['reason']),
    );
  }
}

class ConsultationBookingRepository {
  const ConsultationBookingRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<ConsultationBooking> create(ConsultationBookingRequest request) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.consultations,
      body: request.toJson(),
    );
    final body = ApiJson.map(response.body);
    final data = ApiJson.optionalMap(body['data']) ?? body;
    final consultation =
        ApiJson.optionalMap(data['consultation']) ??
        ApiJson.optionalMap(data['booking']) ??
        data;
    return ConsultationBooking.fromJson(consultation);
  }
}
