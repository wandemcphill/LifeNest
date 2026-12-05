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

class CareCircleTask {
  const CareCircleTask({
    required this.id,
    required this.patientId,
    required this.createdById,
    required this.title,
    required this.status,
    this.description,
    this.dueAt,
    this.completedAt,
  });

  final String id;
  final String patientId;
  final String createdById;
  final String title;
  final String status;
  final String? description;
  final DateTime? dueAt;
  final DateTime? completedAt;

  factory CareCircleTask.fromJson(Map<String, Object?> json) {
    return CareCircleTask(
      id: ApiJson.stringValue(json['id']),
      patientId: ApiJson.stringValue(json['patientId']),
      createdById: ApiJson.stringValue(json['createdById']),
      title: ApiJson.stringValue(json['title']),
      status: ApiJson.stringValue(json['status'], 'open'),
      description: ApiJson.optionalString(json['description']),
      dueAt: _date(json['dueAt']),
      completedAt: _date(json['completedAt']),
    );
  }
}

class CareCircleAppointmentPatient {
  const CareCircleAppointmentPatient({
    required this.id,
    required this.displayName,
    required this.relationship,
  });

  final String id;
  final String displayName;
  final String relationship;

  factory CareCircleAppointmentPatient.fromJson(Map<String, Object?> json) {
    return CareCircleAppointmentPatient(
      id: ApiJson.stringValue(json['id']),
      displayName: ApiJson.stringValue(json['displayName'], 'LifeNest member'),
      relationship: ApiJson.stringValue(json['relationship'], 'caregiver'),
    );
  }
}

class CareCircleRepository {
  CareCircleRepository(this.client);

  final ApiClient client;

  Future<List<CareCircleAppointmentPatient>> listAppointmentPatients() async {
    final response = await client.get(
      LifeNestApiEndpoints.careCircleAppointmentPatients,
    );
    return ApiJson.mapList(response.body)
        .map(CareCircleAppointmentPatient.fromJson)
        .where((patient) => patient.id.isNotEmpty)
        .toList(growable: false);
  }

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
    DateTime? expiresAt,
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
        if (expiresAt != null) 'expiresAt': expiresAt.toUtc().toIso8601String(),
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

  Future<List<CareCircleTask>> listTasks(String patientId) async {
    final response = await client.get(
      LifeNestApiEndpoints.careCircleTasks,
      queryParameters: {'patientId': patientId},
    );
    return ApiJson.mapList(response.body)
        .map(CareCircleTask.fromJson)
        .where((task) => task.id.isNotEmpty)
        .toList(growable: false);
  }

  Future<CareCircleTask> createTask({
    required String patientId,
    required String title,
    String? description,
    DateTime? dueAt,
  }) async {
    final cleanTitle = title.trim();
    if (cleanTitle.isEmpty || cleanTitle.length > 120) {
      throw ArgumentError.value(title, 'title');
    }
    final cleanDescription = description?.trim() ?? '';
    if (cleanDescription.length > 500) {
      throw ArgumentError.value(description, 'description');
    }
    final response = await client.post(
      LifeNestApiEndpoints.careCircleTasks,
      body: {
        'patientId': patientId,
        'title': cleanTitle,
        if (cleanDescription.isNotEmpty) 'description': cleanDescription,
        if (dueAt != null) 'dueAt': dueAt.toUtc().toIso8601String(),
      },
    );
    final task = CareCircleTask.fromJson(ApiJson.map(response.body));
    if (task.id.isEmpty) throw StateError('The care task was not created.');
    return task;
  }

  Future<CareCircleTask> updateTaskStatus(String taskId, String status) async {
    const allowed = {'open', 'in_progress', 'completed', 'cancelled'};
    if (!allowed.contains(status)) {
      throw ArgumentError.value(status, 'status');
    }
    final response = await client.patch(
      LifeNestApiEndpoints.careCircleTaskStatus(taskId),
      body: {'status': status},
    );
    final task = CareCircleTask.fromJson(ApiJson.map(response.body));
    if (task.id.isEmpty) throw StateError('The care task status was not updated.');
    return task;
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
