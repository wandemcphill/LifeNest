import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../../../core/network/security_pin_header.dart';
import 'care_record_source.dart';

/// Member consultation reads and booking.
///
/// Prescription lookup has no by-id route, so [findPrescriptionById] scans
/// each consultation's prescription list.
class ConsultationRepository {
  ConsultationRepository(this.client);

  final ApiClient client;

  Future<List<ProfessionalSummary>> listProfessionals() async {
    final response = await client.get(LifeNestApiEndpoints.medicalProfessionals);
    return readApiRecords(response.body)
        .map(ProfessionalSummary.fromJson)
        .where((item) => item.id.isNotEmpty)
        .toList(growable: false);
  }

  Future<ProfessionalListSnapshot> listProfessionalsWithFallback() async {
    try {
      final professionals = await listProfessionals();
      return ProfessionalListSnapshot(professionals: professionals);
    } catch (error) {
      throw StateError('Professionals could not be loaded.');
    }
  }

  Future<ProfessionalSummary> getProfessional(String professionalId) async {
    final response = await client.get(
      LifeNestApiEndpoints.medicalProfessionalProfile(professionalId),
    );
    final professional = ProfessionalSummary.fromJson(ApiJson.map(response.body));
    if (professional.id.isEmpty) {
      throw StateError('Professional not found');
    }
    return professional.asLive();
  }

  Future<ProfessionalSummary> getProfessionalWithFallback(String professionalId) async {
    try {
      return await getProfessional(professionalId);
    } catch (_) {
      return ProfessionalSummary.demoById(professionalId) ??
          ProfessionalSummary.missing(
            professionalId,
            source: CareRecordSource.offlineFallback,
            fallbackReason: 'repository_unavailable',
          );
    }
  }

  Future<List<ConsultationSlot>> listAvailability({
    String? professionalId,
    int durationMinutes = 30,
    String deliveryType = 'remote',
  }) async {
    final response = await client.get(
      LifeNestApiEndpoints.consultationAvailability,
      queryParameters: {
        if (professionalId != null && professionalId.trim().isNotEmpty)
          'professionalId': professionalId.trim(),
        'durationMinutes': durationMinutes,
        'deliveryType': deliveryType,
        'homeVisit': deliveryType == 'home_visit',
      },
    );
    final body = response.body;
    final slots = body is Map
        ? readApiRecords(ApiJson.map(body)['slots'] ?? body)
        : readApiRecords(body);
    return slots
        .map(ConsultationSlot.fromJson)
        .where((slot) => slot.startsAt.isNotEmpty)
        .toList(growable: false);
  }

  Future<AvailabilitySnapshot> listAvailabilityWithFallback({
    String? professionalId,
    String deliveryType = 'remote',
  }) async {
    try {
      final slots = await listAvailability(
        professionalId: professionalId,
        deliveryType: deliveryType,
      );
      return AvailabilitySnapshot(slots: slots);
    } catch (_) {
      if (deliveryType == 'home_visit') {
        return AvailabilitySnapshot.unavailable(
          reason: 'home_visit_availability_unavailable',
        );
      }
      return AvailabilitySnapshot.unavailable(
        reason: 'repository_unavailable',
      );
    }
  }

  Future<ConsultationRecord> book(BookConsultationCommand command) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultations,
      body: command.toJson(),
    );
    final record = ConsultationRecord.fromJson(ApiJson.map(response.body));
    if (record.id.isEmpty) {
      throw StateError('Consultation was not booked');
    }
    return record.asLive();
  }

  Future<List<ConsultationRecord>> listConsultations({String? patientId}) async {
    final response = await client.get(
      LifeNestApiEndpoints.consultations,
      queryParameters: {
        if (patientId != null && patientId.trim().isNotEmpty)
          'patientId': patientId.trim(),
      },
    );
    return readApiRecords(response.body)
        .map(ConsultationRecord.fromJson)
        .where((item) => item.id.isNotEmpty)
        .toList(growable: false);
  }

  Future<ConsultationListSnapshot> listConsultationsWithFallback({
    String? patientId,
  }) async {
    try {
      final bookings = await listConsultations(patientId: patientId);
      return ConsultationListSnapshot(bookings: bookings);
    } catch (error) {
      throw StateError('Consultations could not be loaded.');
    }
  }

  Future<ConsultationRecord> getConsultation(String consultationId) async {
    final response = await client.get(
      LifeNestApiEndpoints.consultation(consultationId),
    );
    final record = ConsultationRecord.fromJson(ApiJson.map(response.body));
    if (record.id.isEmpty) {
      throw StateError('Consultation not found');
    }
    return record.asLive();
  }

  Future<ConsultationRecord> getConsultationWithFallback(String consultationId) async {
    try {
      return await getConsultation(consultationId);
    } catch (_) {
      return ConsultationRecord.demoById(consultationId) ??
          ConsultationRecord.missing(
            consultationId,
            source: CareRecordSource.offlineFallback,
            fallbackReason: 'repository_unavailable',
          );
    }
  }

  Future<ConsultationRecord> confirm(String consultationId) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationAction(consultationId, 'confirm'),
    );
    return ConsultationRecord.fromJson(ApiJson.map(response.body)).asLive();
  }

  Future<ConsultationRecord> cancel(
    String consultationId, {
    String reason = 'member_request',
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationAction(consultationId, 'cancel'),
      body: {'reason': reason},
    );
    return ConsultationRecord.fromJson(ApiJson.map(response.body)).asLive();
  }

  Future<List<PrescriptionRecord>> listPrescriptions(String consultationId) async {
    final response = await client.get(
      LifeNestApiEndpoints.consultationPrescriptions(consultationId),
    );
    return readApiRecords(response.body)
        .map(PrescriptionRecord.fromJson)
        .where((item) => item.id.isNotEmpty)
        .toList(growable: false);
  }

  /// Cancels a prescription through the Nest cancel contract.
  ///
  /// There is no separate sign endpoint in today's contracts; issued records
  /// stay as-written until cancelled.
  Future<PrescriptionRecord> cancelPrescription(
    String prescriptionId, {
    String reason = 'clinician_request',
    String? pin,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationPrescriptionCancel(prescriptionId),
      headers: securityPinHeaders(pin),
      body: {'reason': reason},
    );
    return PrescriptionRecord.fromJson(ApiJson.map(response.body)).asLive();
  }

  /// Finds a prescription by scanning consultation prescription lists.
  ///
  /// A completed scan that does not contain [prescriptionId] stays a live miss.
  /// Demo records are used only when the lists cannot be read.
  Future<PrescriptionRecord> findPrescriptionById(String prescriptionId) async {
    final id = prescriptionId.trim();
    if (id.isEmpty) {
      return PrescriptionRecord.missing(
        '',
        source: CareRecordSource.offlineFallback,
        fallbackReason: 'missing_id',
      );
    }

    try {
      final bookings = await listConsultations();
      var scanned = bookings.isEmpty;
      for (final booking in bookings) {
        try {
          final prescriptions = await listPrescriptions(booking.id);
          scanned = true;
          final match = firstMatch(prescriptions, (item) => item.id == id);
          if (match != null) {
            return match.asLive();
          }
        } catch (_) {
          continue;
        }
      }
      if (!scanned) {
        throw StateError('prescription lists unavailable');
      }
      return PrescriptionRecord.missing(id, source: CareRecordSource.live);
    } catch (_) {
      return PrescriptionRecord.demoById(id) ??
          PrescriptionRecord.missing(
            id,
            source: CareRecordSource.offlineFallback,
            fallbackReason: 'repository_unavailable',
          );
    }
  }

  Future<ConsultationRecord> pay(String consultationId) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationAction(consultationId, 'pay'),
    );
    return ConsultationRecord.fromJson(ApiJson.map(response.body)).asLive();
  }

  Future<ConsultationRecord> start(
    String consultationId, {
    String? pin,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationAction(consultationId, 'start'),
      headers: securityPinHeaders(pin),
    );
    return ConsultationRecord.fromJson(ApiJson.map(response.body)).asLive();
  }

  Future<ConsultationRecord> complete(
    String consultationId, {
    String? pin,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationAction(consultationId, 'complete'),
      headers: securityPinHeaders(pin),
    );
    return ConsultationRecord.fromJson(ApiJson.map(response.body)).asLive();
  }

  Future<ConsultationRecord> reschedule(
    String consultationId, {
    required String scheduledFor,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationAction(consultationId, 'reschedule'),
      body: {'scheduledFor': scheduledFor},
    );
    return ConsultationRecord.fromJson(ApiJson.map(response.body)).asLive();
  }

  /// Issues a prescription through the Nest write contract.
  ///
  /// The returned status is whatever the API stored. This method does not
  /// add a signature or mark the record signed locally.
  Future<PrescriptionRecord> issuePrescription(
    String consultationId,
    IssuePrescriptionCommand command, {
    String? pin,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationPrescriptions(consultationId),
      headers: securityPinHeaders(pin),
      body: command.toJson(),
    );
    final record = PrescriptionRecord.fromJson(ApiJson.map(response.body));
    if (record.id.isEmpty) {
      throw StateError('Prescription was not issued');
    }
    return record.asLive();
  }

  Future<List<ClinicalIntakeRecord>> listIntake(String consultationId) async {
    final response = await client.get(
      LifeNestApiEndpoints.consultationIntake(consultationId),
    );
    return _clinicalRecords(response.body)
        .map(ClinicalIntakeRecord.fromJson)
        .where((item) => item.id.isNotEmpty || item.symptomSummary.isNotEmpty)
        .toList(growable: false);
  }

  Future<ClinicalIntakeRecord> recordIntake(
    String consultationId, {
    required String symptomSummary,
    String? pin,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationIntake(consultationId),
      headers: securityPinHeaders(pin),
      body: {'symptomSummary': symptomSummary},
    );
    return ClinicalIntakeRecord.fromJson(ApiJson.map(response.body));
  }

  Future<List<ClinicalNoteRecord>> listNotes(String consultationId) async {
    final response = await client.get(
      LifeNestApiEndpoints.consultationNotes(consultationId),
    );
    return _clinicalRecords(response.body)
        .map(ClinicalNoteRecord.fromJson)
        .where((item) => item.id.isNotEmpty || item.content.isNotEmpty)
        .toList(growable: false);
  }

  Future<ClinicalNoteRecord> recordNote(
    String consultationId, {
    required String content,
    String? pin,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationNotes(consultationId),
      headers: securityPinHeaders(pin),
      body: {'content': content},
    );
    return ClinicalNoteRecord.fromJson(ApiJson.map(response.body));
  }

  Future<List<ClinicalTimelineEvent>> listTimeline(String consultationId) async {
    final response = await client.get(
      LifeNestApiEndpoints.consultationTimeline(consultationId),
    );
    return _clinicalRecords(response.body)
        .map(ClinicalTimelineEvent.fromJson)
        .where((item) => item.id.isNotEmpty || item.eventType.isNotEmpty)
        .toList(growable: false);
  }

  Future<List<LabTestOrderRecord>> listTests(String consultationId) async {
    final response = await client.get(
      LifeNestApiEndpoints.consultationTests(consultationId),
    );
    return _clinicalRecords(response.body)
        .map(LabTestOrderRecord.fromJson)
        .where((item) => item.id.isNotEmpty || item.tests.isNotEmpty)
        .toList(growable: false);
  }

  Future<LabTestOrderRecord> orderTests(
    String consultationId, {
    required List<String> tests,
    String? diagnosis,
    String? notes,
    String? pin,
  }) async {
    final response = await client.post(
      LifeNestApiEndpoints.consultationTests(consultationId),
      headers: securityPinHeaders(pin),
      body: {
        'tests': tests,
        if (diagnosis != null && diagnosis.trim().isNotEmpty)
          'diagnosis': diagnosis.trim(),
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      },
    );
    return LabTestOrderRecord.fromJson(ApiJson.map(response.body));
  }
}

class IssuePrescriptionCommand {
  const IssuePrescriptionCommand({
    required this.items,
    this.diagnosis,
    this.notes,
    this.prescribingProviderId,
  });

  final List<PrescriptionLine> items;
  final String? diagnosis;
  final String? notes;
  final String? prescribingProviderId;

  Map<String, Object?> toJson() {
    final diagnosisText = diagnosis?.trim() ?? '';
    final noteText = notes?.trim() ?? '';
    final providerId = prescribingProviderId?.trim() ?? '';
    return {
      if (diagnosisText.isNotEmpty) 'diagnosis': diagnosisText,
      if (noteText.isNotEmpty) 'notes': noteText,
      if (providerId.isNotEmpty) 'prescribingProviderId': providerId,
      'items': [
        for (final item in items)
          {
            'medicineName': item.medicineName,
            'dosage': item.dosage,
            'frequency': item.frequency,
            'duration': item.duration,
            'instructions': item.instructions,
          },
      ],
    };
  }
}

class ClinicalIntakeRecord {
  const ClinicalIntakeRecord({
    required this.id,
    required this.symptomSummary,
    required this.createdAt,
  });

  final String id;
  final String symptomSummary;
  final String createdAt;

  factory ClinicalIntakeRecord.fromJson(Map<String, Object?> json) {
    return ClinicalIntakeRecord(
      id: ApiJson.stringValue(json['id']).trim(),
      symptomSummary: ApiJson.stringValue(json['symptomSummary']).trim(),
      createdAt: ApiJson.stringValue(json['createdAt']).trim(),
    );
  }
}

class ClinicalNoteRecord {
  const ClinicalNoteRecord({
    required this.id,
    required this.content,
    required this.noteType,
    required this.createdAt,
  });

  final String id;
  final String content;
  final String noteType;
  final String createdAt;

  factory ClinicalNoteRecord.fromJson(Map<String, Object?> json) {
    return ClinicalNoteRecord(
      id: ApiJson.stringValue(json['id']).trim(),
      content: ApiJson.stringValue(json['content']).trim(),
      noteType: ApiJson.stringValue(json['noteType']).trim(),
      createdAt: ApiJson.stringValue(json['createdAt']).trim(),
    );
  }
}

class ClinicalTimelineEvent {
  const ClinicalTimelineEvent({
    required this.id,
    required this.eventType,
    required this.createdAt,
  });

  final String id;
  final String eventType;
  final String createdAt;

  factory ClinicalTimelineEvent.fromJson(Map<String, Object?> json) {
    return ClinicalTimelineEvent(
      id: ApiJson.stringValue(json['id']).trim(),
      eventType: ApiJson.stringValue(json['eventType']).trim(),
      createdAt: ApiJson.stringValue(json['createdAt']).trim(),
    );
  }
}

class LabTestOrderRecord {
  const LabTestOrderRecord({
    required this.id,
    required this.status,
    required this.tests,
    required this.createdAt,
  });

  final String id;
  final String status;
  final List<String> tests;
  final String createdAt;

  factory LabTestOrderRecord.fromJson(Map<String, Object?> json) {
    return LabTestOrderRecord(
      id: ApiJson.stringValue(json['id']).trim(),
      status: ApiJson.stringValue(json['status']).trim(),
      tests: ApiJson.stringList(json['tests']),
      createdAt: ApiJson.stringValue(json['createdAt']).trim(),
    );
  }
}

List<Map<String, Object?>> _clinicalRecords(Object? body) {
  if (body is List) {
    return ApiJson.mapList(body);
  }
  final map = ApiJson.map(body);
  for (final key in const <String>[
    'items',
    'data',
    'results',
    'intakes',
    'notes',
    'timeline',
    'tests',
  ]) {
    final value = map[key];
    if (value is List) {
      return ApiJson.mapList(value);
    }
  }
  if (map['id'] != null) {
    return <Map<String, Object?>>[map];
  }
  return const <Map<String, Object?>>[];
}

class BookConsultationCommand {
  const BookConsultationCommand({
    required this.professionalId,
    required this.scheduledFor,
    this.patientId,
    this.durationMinutes = 30,
    this.mode = 'video',
    this.deliveryType = 'remote',
    this.urgency = 'routine',
    this.reason,
    this.homeVisitAddress,
    this.holdId,
  });

  final String professionalId;
  final String scheduledFor;
  final String? patientId;
  final int durationMinutes;
  final String mode;
  final String deliveryType;
  final String urgency;
  final String? reason;
  final Map<String, Object?>? homeVisitAddress;
  final String? holdId;

  Map<String, Object?> toJson() {
    final patient = patientId?.trim() ?? '';
    final note = reason?.trim() ?? '';
    final reservedHoldId = holdId?.trim() ?? '';
    return {
      if (patient.isNotEmpty) 'patientId': patient,
      'professionalId': professionalId.trim(),
      'scheduledFor': scheduledFor,
      'startsAt': scheduledFor,
      'durationMinutes': durationMinutes,
      'mode': mode,
      'deliveryType': deliveryType,
      'urgency': urgency,
      if (note.isNotEmpty) 'reason': note,
      if (deliveryType == 'home_visit' && homeVisitAddress != null)
        'homeVisitAddress': homeVisitAddress,
      if (reservedHoldId.isNotEmpty) 'holdId': reservedHoldId,
    };
  }
}

class ProfessionalSummary {
  const ProfessionalSummary({
    required this.id,
    required this.displayName,
    required this.role,
    required this.specialties,
    required this.district,
    required this.verificationStatus,
    required this.found,
    this.carePhilosophy,
    this.remoteConsultations = true,
    this.homeVisits = false,
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final String id;
  final String displayName;
  final String role;
  final List<String> specialties;
  final String district;
  final String verificationStatus;
  final bool found;
  final String? carePhilosophy;
  final bool remoteConsultations;
  final bool homeVisits;
  final CareRecordSource source;
  final String? fallbackReason;

  String get specialtyLine =>
      specialties.isEmpty ? role : specialties.join(', ');

  factory ProfessionalSummary.fromJson(Map<String, Object?> json) {
    final profile = ApiJson.map(json['marketplaceProfile']);
    final name = ApiJson.stringValue(json['displayName']);
    return ProfessionalSummary(
      id: ApiJson.stringValue(json['id']),
      displayName: name.isEmpty ? 'Professional' : name,
      role: ApiJson.stringValue(json['role'], 'professional'),
      specialties: ApiJson.stringList(
        json['specialties'] ?? profile['dynamicCategoryLabels'],
      ),
      district: ApiJson.stringValue(json['district']),
      verificationStatus: ApiJson.stringValue(
        json['verificationStatus'],
        'approved',
      ),
      found: ApiJson.stringValue(json['id']).isNotEmpty,
      carePhilosophy: ApiJson.optionalString(profile['carePhilosophy']),
      remoteConsultations: ApiJson.boolValue(
        profile['remoteConsultations'],
        true,
      ),
      homeVisits: ApiJson.boolValue(profile['homeVisits']),
    );
  }

  ProfessionalSummary asLive() {
    return ProfessionalSummary(
      id: id,
      displayName: displayName,
      role: role,
      specialties: specialties,
      district: district,
      verificationStatus: verificationStatus,
      found: found,
      carePhilosophy: carePhilosophy,
      remoteConsultations: remoteConsultations,
      homeVisits: homeVisits,
    );
  }

  static const List<ProfessionalSummary> demoCatalog = <ProfessionalSummary>[
    ProfessionalSummary(
      id: 'prof-amara',
      displayName: 'Dr. Amara Okonkwo',
      role: 'doctor',
      specialties: <String>['General practice'],
      district: LifeNestDistrictCodes.medSphere,
      verificationStatus: 'approved',
      found: true,
      carePhilosophy: 'Unhurried visits, in the room or on video.',
      remoteConsultations: true,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
    ProfessionalSummary(
      id: 'prof-tunde',
      displayName: 'Dr. Tunde Bello',
      role: 'doctor',
      specialties: <String>['Women\'s health'],
      district: LifeNestDistrictCodes.medSphere,
      verificationStatus: 'approved',
      found: true,
      carePhilosophy: 'Clinic visits with time for questions.',
      remoteConsultations: false,
      homeVisits: false,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
  ];

  static ProfessionalSummary? demoById(String professionalId) {
    return firstMatch(demoCatalog, (item) => item.id == professionalId.trim());
  }

  static ProfessionalSummary missing(
    String professionalId, {
    required CareRecordSource source,
    String? fallbackReason,
  }) {
    return ProfessionalSummary(
      id: professionalId,
      displayName: 'Professional unavailable',
      role: 'professional',
      specialties: const <String>[],
      district: '',
      verificationStatus: 'unavailable',
      found: false,
      source: source,
      fallbackReason: fallbackReason,
    );
  }
}

class ProfessionalListSnapshot {
  const ProfessionalListSnapshot({
    required this.professionals,
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final List<ProfessionalSummary> professionals;
  final CareRecordSource source;
  final String? fallbackReason;

  factory ProfessionalListSnapshot.demo({String reason = 'demo_seed'}) {
    return ProfessionalListSnapshot(
      professionals: ProfessionalSummary.demoCatalog,
      source: CareRecordSource.offlineFallback,
      fallbackReason: reason,
    );
  }
}

class ConsultationSlot {
  const ConsultationSlot({
    required this.startsAt,
    required this.endsAt,
    this.status = 'available',
    this.windowId = '',
    this.mode = 'video',
    this.professionalId = '',
    this.reason,
    this.conflictingConsultationId,
    this.conflictingHoldId,
  });

  final String startsAt;
  final String endsAt;
  final String status;
  final String windowId;
  final String mode;
  final String professionalId;
  final String? reason;
  final String? conflictingConsultationId;
  final String? conflictingHoldId;

  String get label => '$startsAt · $mode';

  factory ConsultationSlot.fromJson(Map<String, Object?> json) {
    return ConsultationSlot(
      startsAt: ApiJson.stringValue(json['startsAt'], ApiJson.stringValue(json['scheduledFor'])),
      endsAt: ApiJson.stringValue(json['endsAt']),
      status: ApiJson.stringValue(json['status'], 'available'),
      windowId: ApiJson.stringValue(json['windowId']),
      mode: ApiJson.stringValue(json['mode'], 'video'),
      professionalId: ApiJson.stringValue(json['professionalId']),
      reason: _optionalSlotText(json['reason']),
      conflictingConsultationId: _optionalSlotText(json['conflictingConsultationId']),
      conflictingHoldId: _optionalSlotText(json['conflictingHoldId']),
    );
  }

  static String? _optionalSlotText(Object? value) {
    final text = ApiJson.stringValue(value);
    return text.isEmpty ? null : text;
  }

  static List<ConsultationSlot> demoFor(String? professionalId) {
    final id = (professionalId == null || professionalId.trim().isEmpty)
        ? 'prof-amara'
        : professionalId.trim();
    return <ConsultationSlot>[
      ConsultationSlot(
        professionalId: id,
        startsAt: '2026-12-06T09:00:00.000Z',
        endsAt: '2026-12-06T09:30:00.000Z',
        windowId: 'slot-morning',
        mode: 'video',
      ),
      ConsultationSlot(
        professionalId: id,
        startsAt: '2026-12-06T11:00:00.000Z',
        endsAt: '2026-12-06T11:30:00.000Z',
        windowId: 'slot-midday',
        mode: 'video',
      ),
    ];
  }
}

class AvailabilitySnapshot {
  const AvailabilitySnapshot({
    required this.slots,
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final List<ConsultationSlot> slots;
  final CareRecordSource source;
  final String? fallbackReason;

  factory AvailabilitySnapshot.unavailable({
    String reason = 'availability_unavailable',
  }) {
    return AvailabilitySnapshot(
      slots: const <ConsultationSlot>[],
      source: CareRecordSource.offlineFallback,
      fallbackReason: reason,
    );
  }

  factory AvailabilitySnapshot.demo({
    String? professionalId,
    String reason = 'demo_seed',
  }) {
    return AvailabilitySnapshot(
      slots: ConsultationSlot.demoFor(professionalId),
      source: CareRecordSource.offlineFallback,
      fallbackReason: reason,
    );
  }
}

class ConsultationRecord {
  const ConsultationRecord({
    required this.id,
    required this.professionalId,
    required this.status,
    required this.mode,
    required this.scheduledFor,
    required this.found,
    this.patientId = '',
    this.deliveryType = 'remote',
    this.reason,
    this.paymentStatus = 'pending',
    this.currency = 'NGN',
    this.amount = 0,
    this.professionalName = '',
    this.roomId = '',
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final String id;
  final String patientId;
  final String professionalId;
  final String professionalName;
  final String status;
  final String mode;
  final String deliveryType;
  final String scheduledFor;
  final String? reason;
  final String paymentStatus;
  final String currency;
  final int amount;
  final String roomId;
  final bool found;
  final CareRecordSource source;
  final String? fallbackReason;

  bool get isVideo => mode == 'video';

  String get title {
    if (professionalName.isNotEmpty) {
      return professionalName;
    }
    if (professionalId.isNotEmpty) {
      return professionalId;
    }
    return 'Consultation';
  }

  factory ConsultationRecord.fromJson(Map<String, Object?> json) {
    final id = ApiJson.stringValue(json['id']);
    return ConsultationRecord(
      id: id,
      patientId: ApiJson.stringValue(json['patientId']),
      professionalId: ApiJson.stringValue(json['professionalId']),
      professionalName: ApiJson.stringValue(json['professionalName']),
      status: ApiJson.stringValue(json['status'], 'booked'),
      mode: ApiJson.stringValue(json['mode'], 'video'),
      deliveryType: ApiJson.stringValue(json['deliveryType'], 'remote'),
      scheduledFor: ApiJson.stringValue(
        json['scheduledFor'],
        ApiJson.stringValue(json['startsAt']),
      ),
      reason: ApiJson.optionalString(json['reason']),
      paymentStatus: ApiJson.stringValue(json['paymentStatus'], 'pending'),
      currency: ApiJson.stringValue(json['currency'], 'NGN'),
      amount: ApiJson.intValue(json['amount']),
      roomId: ApiJson.stringValue(json['roomId']),
      found: id.isNotEmpty,
    );
  }

  ConsultationRecord asLive() {
    return ConsultationRecord(
      id: id,
      patientId: patientId,
      professionalId: professionalId,
      professionalName: professionalName,
      status: status,
      mode: mode,
      deliveryType: deliveryType,
      scheduledFor: scheduledFor,
      reason: reason,
      paymentStatus: paymentStatus,
      currency: currency,
      amount: amount,
      roomId: roomId,
      found: found,
    );
  }

  static const List<ConsultationRecord> demoCatalog = <ConsultationRecord>[
    ConsultationRecord(
      id: 'consult-demo-followup',
      patientId: 'member-demo',
      professionalId: 'prof-amara',
      professionalName: 'Dr. Amara Okonkwo',
      status: 'confirmed',
      mode: 'video',
      deliveryType: 'remote',
      scheduledFor: '2026-12-06T09:00:00.000Z',
      reason: 'Follow-up on a recent visit.',
      paymentStatus: 'paid',
      found: true,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
    ConsultationRecord(
      id: 'consult-demo-clinic',
      patientId: 'member-demo',
      professionalId: 'prof-tunde',
      professionalName: 'Dr. Tunde Bello',
      status: 'booked',
      mode: 'in_person',
      deliveryType: 'facility',
      scheduledFor: '2026-12-08T13:00:00.000Z',
      reason: 'Clinic conversation.',
      found: true,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
  ];

  static ConsultationRecord? demoById(String consultationId) {
    return firstMatch(demoCatalog, (item) => item.id == consultationId.trim());
  }

  static ConsultationRecord missing(
    String consultationId, {
    required CareRecordSource source,
    String? fallbackReason,
  }) {
    return ConsultationRecord(
      id: consultationId,
      professionalId: '',
      status: 'unavailable',
      mode: 'video',
      scheduledFor: '',
      found: false,
      source: source,
      fallbackReason: fallbackReason,
    );
  }
}

class ConsultationListSnapshot {
  const ConsultationListSnapshot({
    required this.bookings,
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final List<ConsultationRecord> bookings;
  final CareRecordSource source;
  final String? fallbackReason;

  factory ConsultationListSnapshot.demo({String reason = 'demo_seed'}) {
    return ConsultationListSnapshot(
      bookings: ConsultationRecord.demoCatalog,
      source: CareRecordSource.offlineFallback,
      fallbackReason: reason,
    );
  }
}

class PrescriptionLine {
  const PrescriptionLine({
    required this.medicineName,
    this.dosage = '',
    this.frequency = '',
    this.duration = '',
    this.instructions = '',
  });

  final String medicineName;
  final String dosage;
  final String frequency;
  final String duration;
  final String instructions;

  factory PrescriptionLine.fromJson(Map<String, Object?> json) {
    return PrescriptionLine(
      medicineName: ApiJson.stringValue(
        json['medicineName'],
        ApiJson.stringValue(json['name'], 'Item'),
      ),
      dosage: ApiJson.stringValue(json['dosage']),
      frequency: ApiJson.stringValue(json['frequency']),
      duration: ApiJson.stringValue(json['duration']),
      instructions: ApiJson.stringValue(json['instructions']),
    );
  }

  static List<PrescriptionLine> fromBody(Object? value) {
    if (value is! List) {
      return const <PrescriptionLine>[];
    }
    return <PrescriptionLine>[
      for (final item in value)
        if (item is Map)
          PrescriptionLine.fromJson(ApiJson.map(item))
        else if (item != null)
          PrescriptionLine(medicineName: item.toString()),
    ];
  }
}

class PrescriptionRecord {
  const PrescriptionRecord({
    required this.id,
    required this.consultationId,
    required this.status,
    required this.items,
    required this.found,
    this.diagnosis = '',
    this.notes = '',
    this.professionalId = '',
    this.issuedAt = '',
    this.source = CareRecordSource.live,
    this.fallbackReason,
  });

  final String id;
  final String consultationId;
  final String professionalId;
  final String status;
  final String diagnosis;
  final String notes;
  final String issuedAt;
  final List<PrescriptionLine> items;
  final bool found;
  final CareRecordSource source;
  final String? fallbackReason;

  factory PrescriptionRecord.fromJson(Map<String, Object?> json) {
    final id = ApiJson.stringValue(json['id']);
    return PrescriptionRecord(
      id: id,
      consultationId: ApiJson.stringValue(json['consultationId']),
      professionalId: ApiJson.stringValue(json['professionalId']),
      status: ApiJson.stringValue(json['status'], 'issued'),
      diagnosis: ApiJson.stringValue(json['diagnosis']),
      notes: ApiJson.stringValue(json['notes']),
      issuedAt: ApiJson.stringValue(json['issuedAt']),
      items: PrescriptionLine.fromBody(json['items']),
      found: id.isNotEmpty,
    );
  }

  PrescriptionRecord asLive() {
    return PrescriptionRecord(
      id: id,
      consultationId: consultationId,
      professionalId: professionalId,
      status: status,
      diagnosis: diagnosis,
      notes: notes,
      issuedAt: issuedAt,
      items: items,
      found: found,
    );
  }

  static const List<PrescriptionRecord> demoCatalog = <PrescriptionRecord>[
    PrescriptionRecord(
      id: 'rx-demo-1',
      consultationId: 'consult-demo-followup',
      professionalId: 'prof-amara',
      status: 'issued',
      diagnosis: 'Sample record from a follow-up visit.',
      notes: 'Take this to the pharmacy named on the record. This sample is not a new instruction.',
      issuedAt: '2026-12-05T10:00:00.000Z',
      items: <PrescriptionLine>[
        PrescriptionLine(
          medicineName: 'Sample item on file',
          dosage: 'As written by the prescriber',
          frequency: 'As written by the prescriber',
          duration: 'As written by the prescriber',
          instructions: 'Pharmacist label is the instruction to follow.',
        ),
      ],
      found: true,
      source: CareRecordSource.offlineFallback,
      fallbackReason: 'demo_seed',
    ),
  ];

  static PrescriptionRecord? demoById(String prescriptionId) {
    return firstMatch(demoCatalog, (item) => item.id == prescriptionId.trim());
  }

  static PrescriptionRecord missing(
    String prescriptionId, {
    required CareRecordSource source,
    String? fallbackReason,
  }) {
    return PrescriptionRecord(
      id: prescriptionId,
      consultationId: '',
      status: 'unavailable',
      items: const <PrescriptionLine>[],
      found: false,
      source: source,
      fallbackReason: fallbackReason,
    );
  }
}
