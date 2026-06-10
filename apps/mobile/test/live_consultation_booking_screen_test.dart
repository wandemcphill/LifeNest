import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/consultations/data/consultation_booking_repository.dart';
import 'package:lifenest_mobile/features/consultations/screens/consultation_room_screen.dart';
import 'package:lifenest_mobile/features/consultations/screens/live_consultation_booking_screen.dart';
import 'package:lifenest_mobile/features/protected_transactions/data/protected_transactions_repository.dart';

void main() {
  testWidgets('booking flow creates protected consultation and opens room', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1200, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final consultation = ConsultationBooking(
      id: 'consultation-1',
      patientId: 'patient-1',
      professionalId: 'professional-1',
      status: 'scheduled',
      amount: 15000,
      currency: 'NGN',
      scheduledAt: '2026-06-10T09:00:00.000Z',
      reason: 'Clinical consultation request',
    );
    final transaction = ProtectedTransaction(
      id: 'protected-1',
      status: 'awaiting_payment',
      protectedReference: 'prot-ref-1',
      paymentReference: 'pay-ref-1',
      entityType: 'consultation',
      entityId: consultation.id,
      recipientId: consultation.professionalId,
      principalAmount: consultation.amount,
      escrowFeeAmount: 300,
      totalPaymentAmount: 15300,
      currency: consultation.currency,
      autoReleaseAt: null,
      releasedAt: null,
    );

    final consultationRepository = _FakeConsultationRepository(consultation);
    final protectedTransactionsRepository = _FakeProtectedTransactionsRepository(
      transaction: transaction,
    );

    await tester.pumpWidget(
      MaterialApp(
        home: LiveConsultationBookingScreen(
          consultationRepository: consultationRepository,
          protectedTransactionsRepository: protectedTransactionsRepository,
        ),
      ),
    );

    await tester.enterText(find.widgetWithText(TextFormField, 'Patient ID'), 'patient-1');
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Professional ID'),
      'professional-1',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Reason'),
      'Clinical consultation request',
    );
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Scheduled time'),
      '2026-06-10T09:00:00.000Z',
    );
    await tester.enterText(find.widgetWithText(TextFormField, 'Amount'), '15000');

    await tester.tap(find.widgetWithText(FilledButton, 'Create protected booking'));
    await tester.pumpAndSettle();

    expect(consultationRepository.lastRequest, isNotNull);
    expect(protectedTransactionsRepository.lastCheckoutInput, isNotNull);
    expect(find.text('Consultation created and protected payment started.'), findsOneWidget);
    expect(find.text('Protected transaction ID'), findsOneWidget);
    expect(find.text('pay-ref-1'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Enter consultation room'));
    await tester.pumpAndSettle();

    expect(find.byType(ConsultationRoomScreen), findsOneWidget);
    expect(find.text('Session context'), findsOneWidget);
    expect(find.text('consultation-1'), findsWidgets);
    expect(find.text('protected-1'), findsWidgets);
    expect(find.text('pay-ref-1'), findsWidgets);
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient() : super(baseUri: Uri.parse('http://localhost/api'));
}

class _FakeConsultationRepository extends ConsultationBookingRepository {
  _FakeConsultationRepository(this._consultation) : super(_FakeApiClient());

  final ConsultationBooking _consultation;
  ConsultationBookingRequest? lastRequest;

  @override
  Future<ConsultationBooking> create(ConsultationBookingRequest request) async {
    lastRequest = request;
    return _consultation;
  }
}

class _FakeProtectedTransactionsRepository extends ProtectedTransactionsRepository {
  _FakeProtectedTransactionsRepository({required this.transaction})
      : super(_FakeApiClient());

  final ProtectedTransaction transaction;
  JsonMap? lastCheckoutInput;
  String? lastTransactionId;

  @override
  Future<ProtectedCheckoutResult> checkout(JsonMap input) async {
    lastCheckoutInput = input;
    return ProtectedCheckoutResult(
      mode: 'escrow_required',
      quote: ProtectedTransactionQuote(
        amount: transaction.principalAmount,
        currency: transaction.currency,
        protectionMode: 'escrow',
        useEscrow: true,
        escrowFeeAmount: transaction.escrowFeeAmount,
        totalPaymentAmount: transaction.totalPaymentAmount,
        trustSignals: const <String>['manual_review'],
      ),
      transaction: transaction,
      paymentIntent: <String, Object?>{'reference': transaction.paymentReference},
    );
  }

  @override
  Future<ProtectedTransaction> getTransaction(String id) async {
    lastTransactionId = id;
    return transaction;
  }
}
