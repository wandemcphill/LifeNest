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
    this.currency = 'NGN',
  });

  final String patientId;
  final String professionalId;
  final String reason;
  final String scheduledAt;
  final double amount;
  final String currency;

  Map<String, Object?> toJson() {
    return {
      'patientId': patientId,
      'professionalId': professionalId,
      'reason': reason,
      'scheduledAt': scheduledAt,
      'amount': amount,
      'currency': currency,
    };
  }
}

class ConsultationBooking {
  const ConsultationBooking({
    required this.id,
    required this.status,
    required this.patientId,
    required this.professionalId,
    required this.amount,
    required this.currency,
  });

  final String id;
  final String status;
  final String patientId;
  final String professionalId;
  final double amount;
  final String currency;

  factory ConsultationBooking.fromJson(Map<String, Object?> json) {
    final source =
        ApiJson.optionalMap(json['consultation']) ??
        ApiJson.optionalMap(json['booking']) ??
        ApiJson.optionalMap(json['data']) ??
        json;
    return ConsultationBooking(
      id: ApiJson.stringValue(source['id']),
      status: ApiJson.stringValue(source['status'], 'created'),
      patientId: ApiJson.stringValue(source['patientId']),
      professionalId: ApiJson.stringValue(source['professionalId']),
      amount: ApiJson.doubleValue(source['amount']),
      currency: ApiJson.stringValue(source['currency'], 'NGN'),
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
    return ConsultationBooking.fromJson(ApiJson.map(response.body));
  }

  Future<ConsultationBooking> getStatus(String id) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.consultation(id),
    );
    return ConsultationBooking.fromJson(ApiJson.map(response.body));
  }
}
