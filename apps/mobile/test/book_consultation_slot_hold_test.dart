import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/consultations/data/care_record_source.dart';
import 'package:lifenest_mobile/features/consultations/data/consultation_repository.dart';
import 'package:lifenest_mobile/features/consultations/ui/book_consultation_screen.dart';
import 'package:lifenest_mobile/features/medical/data/provider_marketplace_repository.dart';

void main() {
  testWidgets('booking sends the slot hold and keeps it when the visit is booked', (
    tester,
  ) async {
    final consultations = _FakeConsultationRepository();
    final marketplace = _FakeMarketplace(holdId: 'hold-1');

    await _pumpBooking(
      tester,
      consultations: consultations,
      marketplace: marketplace,
    );
    await tester.tap(find.text('Request this time'));
    await tester.pumpAndSettle();

    expect(consultations.bookedCommands, hasLength(1));
    expect(consultations.bookedCommands.single.holdId, 'hold-1');
    expect(consultations.bookedCommands.single.durationMinutes, 30);
    expect(marketplace.released, isEmpty);
    expect(find.text('booked-route'), findsOneWidget);
  });

  testWidgets('a failed booking releases the slot hold', (tester) async {
    final consultations = _FakeConsultationRepository(
      error: ApiRequestException(
        ApiResponse(
          uri: Uri.parse('https://api.lifenest.test/consultations'),
          statusCode: 409,
          headers: const {},
          body: const {
            'message':
                'Consultation slot is unavailable: consultation_slot_held',
          },
          rawBody: '',
        ),
      ),
    );
    final marketplace = _FakeMarketplace(holdId: 'hold-1');

    await _pumpBooking(
      tester,
      consultations: consultations,
      marketplace: marketplace,
    );
    await tester.tap(find.text('Request this time'));
    await tester.pumpAndSettle();

    expect(marketplace.released, ['hold-1']);
    expect(
      find.text(
        'That time is held for another patient. Choose another open slot.',
      ),
      findsOneWidget,
    );
    expect(find.text('booked-route'), findsNothing);
  });

  testWidgets('booking does not continue when the hold has no id', (tester) async {
    final consultations = _FakeConsultationRepository();
    final marketplace = _FakeMarketplace(holdId: ' ');

    await _pumpBooking(
      tester,
      consultations: consultations,
      marketplace: marketplace,
    );
    await tester.tap(find.text('Request this time'));
    await tester.pumpAndSettle();

    expect(consultations.bookedCommands, isEmpty);
    expect(marketplace.released, isEmpty);
    expect(find.text('That time could not be held for booking.'), findsOneWidget);
  });

  testWidgets('booking does not hold a visit without a real professional', (
    tester,
  ) async {
    final consultations = _FakeConsultationRepository();
    final marketplace = _FakeMarketplace(holdId: 'hold-1');

    await _pumpBooking(
      tester,
      consultations: consultations,
      marketplace: marketplace,
    );
    await tester.enterText(
      find.byKey(const ValueKey('booking-professional')),
      'professional:demo',
    );
    await tester.tap(find.text('Request this time'));
    await tester.pumpAndSettle();

    expect(find.text('Enter the professional for this visit.'), findsOneWidget);
    expect(consultations.bookedCommands, isEmpty);
    expect(marketplace.created, isEmpty);
  });

  testWidgets('a failed hold release tells the member the time may stay held', (
    tester,
  ) async {
    final consultations = _FakeConsultationRepository(
      error: StateError('consultation service unavailable'),
    );
    final marketplace = _FakeMarketplace(holdId: 'hold-1', releaseFails: true);

    await _pumpBooking(
      tester,
      consultations: consultations,
      marketplace: marketplace,
    );
    await tester.tap(find.text('Request this time'));
    await tester.pumpAndSettle();

    expect(
      find.textContaining('The time may stay held until it expires.'),
      findsOneWidget,
    );
  });
}

Future<void> _pumpBooking(
  WidgetTester tester, {
  required _FakeConsultationRepository consultations,
  required _FakeMarketplace marketplace,
}) async {
  tester.view.physicalSize = const Size(1200, 1800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);

  await tester.pumpWidget(
    MaterialApp(
      onGenerateRoute: (settings) {
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (_) => const Scaffold(body: Text('booked-route')),
        );
      },
      home: BookConsultationScreen(
        repository: consultations,
        marketplaceRepository: marketplace,
        currentUserId: 'patient-1',
        patientId: 'patient-1',
        professionalId: 'professional-1',
      ),
    ),
  );
  await tester.pumpAndSettle();
}

class _FakeConsultationRepository extends ConsultationRepository {
  _FakeConsultationRepository({this.error})
    : super(ApiClient(baseUri: Uri.parse('https://api.lifenest.test')));

  final Object? error;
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
    final failure = error;
    if (failure != null) {
      throw failure;
    }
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

class _FakeMarketplace extends HealthcareProviderMarketplaceRepository {
  _FakeMarketplace({required this.holdId, this.releaseFails = false})
    : super(ApiClient(baseUri: Uri.parse('https://api.lifenest.test')));

  final String holdId;
  final bool releaseFails;
  final released = <String>[];
  final created = <String>[];

  @override
  Future<HealthcareProviderSlotHoldReadiness> checkSlotHoldReadiness(
    HealthcareProviderSlotHoldReadinessRequest request,
  ) async {
    return HealthcareProviderSlotHoldReadiness(
      professionalId: request.professionalId,
      available: true,
      startsAt: request.scheduledFor,
      endsAt: request.scheduledFor,
    );
  }

  @override
  Future<HealthcareProviderSlotHold> createSlotHold(
    HealthcareProviderSlotHoldRequest request,
  ) async {
    created.add(request.professionalId);
    return _hold(holdId, 'held');
  }

  @override
  Future<HealthcareProviderSlotHold> releaseSlotHold(
    String releasedHoldId, {
    String? reason,
  }) async {
    if (releaseFails) {
      throw StateError('release unavailable');
    }
    released.add(releasedHoldId);
    return _hold(releasedHoldId, 'released');
  }

  HealthcareProviderSlotHold _hold(String id, String status) {
    return HealthcareProviderSlotHold(
      id: id,
      patientId: 'patient-1',
      professionalId: 'professional-1',
      startsAt: '2026-12-06T09:00:00.000Z',
      endsAt: '2026-12-06T09:30:00.000Z',
      durationMinutes: 30,
      mode: 'video',
      deliveryType: 'remote',
      urgency: 'routine',
      status: status,
      expiresAt: '2026-12-06T09:10:00.000Z',
      createdAt: '2026-12-06T08:00:00.000Z',
      updatedAt: '2026-12-06T08:00:00.000Z',
    );
  }
}
