import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class CareCircleGrant {
  const CareCircleGrant({
    required this.id,
    required this.patientId,
    required this.caregiverId,
    required this.invitedById,
    required this.status,
    required this.permissions,
    this.patientName,
    this.caregiverName,
    this.expiresAt,
    this.acceptedAt,
    this.revokedAt,
  });

  final String id;
  final String patientId;
  final String caregiverId;
  final String invitedById;
  final String status;
  final List<String> permissions;
  final String? patientName;
  final String? caregiverName;
  final DateTime? expiresAt;
  final DateTime? acceptedAt;
  final DateTime? revokedAt;

  bool get hasAppointmentAccess => permissions.contains('appointments');

  bool isExpiredAt(DateTime now) =>
      expiresAt != null && !expiresAt!.isAfter(now);

  factory CareCircleGrant.fromJson(Map<String, Object?> json) {
    final patient = ApiJson.map(json['patient']);
    final caregiver = ApiJson.map(json['caregiver']);
    return CareCircleGrant(
      id: ApiJson.stringValue(json['id']),
      patientId: ApiJson.stringValue(json['patientId']),
      caregiverId: ApiJson.stringValue(json['caregiverId']),
      invitedById: ApiJson.stringValue(json['invitedById']),
      status: ApiJson.stringValue(json['status'], 'pending'),
      permissions: ApiJson.stringList(json['permissions']),
      patientName: ApiJson.optionalString(
        patient['displayName'] ?? patient['fullName'],
      ),
      caregiverName: ApiJson.optionalString(
        caregiver['displayName'] ?? caregiver['fullName'],
      ),
      expiresAt: _date(json['expiresAt']),
      acceptedAt: _date(json['acceptedAt']),
      revokedAt: _date(json['revokedAt']),
    );
  }
}

class CareCircleAppointment {
  const CareCircleAppointment({
    required this.id,
    required this.professionalId,
    required this.scheduledFor,
    required this.status,
    required this.mode,
    required this.deliveryType,
  });

  final String id;
  final String professionalId;
  final DateTime? scheduledFor;
  final String status;
  final String mode;
  final String deliveryType;

  factory CareCircleAppointment.fromJson(Map<String, Object?> json) {
    return CareCircleAppointment(
      id: ApiJson.stringValue(json['id']),
      professionalId: ApiJson.stringValue(json['professionalId']),
      scheduledFor: _date(json['scheduledFor']),
      status: ApiJson.stringValue(json['status'], 'requested'),
      mode: ApiJson.stringValue(json['mode']),
      deliveryType: ApiJson.stringValue(json['deliveryType']),
    );
  }
}

DateTime? _date(Object? value) {
  if (value == null) return null;
  return DateTime.tryParse(value.toString());
}

class CareCircleRepository {
  CareCircleRepository(this.client);

  final ApiClient client;

  Future<List<CareCircleGrant>> listGrants() async {
    final response = await client.get(LifeNestApiEndpoints.careCircle);
    return ApiJson.mapList(response.body)
        .map(CareCircleGrant.fromJson)
        .where((grant) => grant.id.isNotEmpty)
        .toList(growable: false);
  }

  Future<CareCircleGrant> invite({
    required String caregiverEmail,
    required List<String> permissions,
    String? patientId,
  }) async {
    final email = caregiverEmail.trim().toLowerCase();
    if (email.isEmpty) {
      throw ArgumentError.value(caregiverEmail, 'caregiverEmail');
    }
    final response = await client.post(
      LifeNestApiEndpoints.careCircleInvitations,
      body: {
        'caregiverEmail': email,
        'permissions': permissions,
        if (patientId != null && patientId.trim().isNotEmpty)
          'patientId': patientId.trim(),
      },
    );
    final grant = CareCircleGrant.fromJson(ApiJson.map(response.body));
    if (grant.id.isEmpty) {
      throw StateError('The caregiver invitation was not created.');
    }
    return grant;
  }

  Future<CareCircleGrant> accept(String grantId) async {
    final response = await client.post(
      LifeNestApiEndpoints.careCircleAccept(grantId),
    );
    final grant = CareCircleGrant.fromJson(ApiJson.map(response.body));
    if (grant.id.isEmpty) {
      throw StateError('The caregiver invitation could not be accepted.');
    }
    return grant;
  }

  Future<CareCircleGrant> revoke(String grantId) async {
    final response = await client.post(
      LifeNestApiEndpoints.careCircleRevoke(grantId),
    );
    final grant = CareCircleGrant.fromJson(ApiJson.map(response.body));
    if (grant.id.isEmpty) {
      throw StateError('Caregiver access could not be revoked.');
    }
    return grant;
  }

  Future<List<CareCircleAppointment>> listAppointments(String patientId) async {
    final response = await client.get(
      LifeNestApiEndpoints.consultations,
      queryParameters: {'patientId': patientId},
    );
    return ApiJson.mapList(response.body)
        .map(CareCircleAppointment.fromJson)
        .where((appointment) => appointment.id.isNotEmpty)
        .toList(growable: false);
  }
}
