import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/care_circle/data/care_circle_repository.dart';
import 'package:lifenest_mobile/features/consultations/data/care_record_source.dart';
import 'package:lifenest_mobile/features/consultations/data/consultation_repository.dart';
import 'package:lifenest_mobile/features/consultations/ui/book_consultation_screen.dart';

void main() {
  testWidgets('guardian can select an authorized dependent and book for them', (tester) async {
    final consultations = _FakeConsultationRepository();
    final careCircle = _FakeCareCircleRepository([
      const CareCircleAppointmentPatient(
        id: 'guardian-1',
        displayName: 'Guardian Member',
        relationship: 'self',
      ),
      const CareCircleAppointmentPatient(
        id: 'minor-1',
        displayName: 'Minor Dependent',
        relationship: 'dependent',
      ),
    ]);

    tester.view.physicalSize = const Size(1200, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        home: BookConsultationScreen(
          repository: consultations,
          careCircleRepository: careCircle,
          currentUserId: 'guardian-1',
          patientId: 'guardian-1',
          professionalId: 'professional-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Booking for'), findsOneWidget);
    expect(find.textContaining('Guardian Member'), findsOneWidget);

    final patientField = find.byType(DropdownButtonFormField<String>);
    await tester.ensureVisible(patientField);
    await tester.tap(patientField);
    await tester.pumpAndSettle();
    final dependentOption = find.text('Minor Dependent · Dependent').last;
    await tester.ensureVisible(dependentOption);
    await tester.tap(dependentOption);
    await tester.pumpAndSettle();

    await tester.tap(find.text('Request this time'));
    await tester.pumpAndSettle();

    expect(consultations.bookedCommands, hasLength(1));
    expect(consultations.bookedCommands.single.patientId, 'minor-1');
    expect(
      find.text(
        'Appointment requested for Minor Dependent. You can follow its schedule in Family Care.',
      ),
      findsOneWidget,
    );
  });

  testWidgets('appointment-only caregiver sees only patient choices returned by server', (tester) async {
    final consultations = _FakeConsultationRepository();
    final careCircle = _FakeCareCircleRepository([
      const CareCircleAppointmentPatient(
        id: 'caregiver-1',
        displayName: 'Caregiver Member',
        relationship: 'self',
      ),
      const CareCircleAppointmentPatient(
        id: 'patient-1',
        displayName: 'Adult Patient',
        relationship: 'caregiver',
      ),
    ]);

    tester.view.physicalSize = const Size(1200, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        home: BookConsultationScreen(
          repository: consultations,
          careCircleRepository: careCircle,
          currentUserId: 'caregiver-1',
          patientId: 'caregiver-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    expect(find.text('Adult Patient · Caregiver access'), findsOneWidget);
    expect(find.text('Unlisted Patient'), findsNothing);
  });
}

class _FakeCareCircleRepository extends CareCircleRepository {
  _FakeCareCircleRepository(this.patients)
    : super(ApiClient(baseUri: Uri.parse('https://api.lifenest.test')));

  final List<CareCircleAppointmentPatient> patients;

  @override
  Future<List<CareCircleAppointmentPatient>> listAppointmentPatients() async {
    return patients;
  }
}

class _FakeConsultationRepository extends ConsultationRepository {
  _FakeConsultationRepository()
    : super(ApiClient(baseUri: Uri.parse('https://api.lifenest.test')));

  final bookedCommands = <BookConsultationCommand>[];

  @override
  Future<AvailabilitySnapshot> listAvailabilityWithFallback({
    String? professionalId,
    String deliveryType = 'remote',
  }) async {
    return const AvailabilitySnapshot(
      slots: [
        ConsultationSlot(
          startsAt: '2026-12-06T09:00:00.000Z',
          endsAt: '2026-12-06T09:30:00.000Z',
          mode: 'video',
          professionalId: 'professional-1',
        ),
      ],
    );
  }

  @override
  Future<ConsultationRecord> book(BookConsultationCommand command) async {
    bookedCommands.add(command);
    return ConsultationRecord(
      id: 'appointment-1',
      patientId: command.patientId ?? '',
      professionalId: command.professionalId,
      status: 'requested',
      mode: command.mode,
      deliveryType: command.deliveryType,
      scheduledFor: command.scheduledFor,
      found: true,
      source: CareRecordSource.live,
    );
  }
}
