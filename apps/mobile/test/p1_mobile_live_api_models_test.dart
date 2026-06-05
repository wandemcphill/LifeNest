import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/api/payment_repository.dart';
import 'package:lifenest_mobile/features/consultations/data/consultation_booking_repository.dart';

void main() {
  group('P1 mobile live API models', () {
    test('parses provider payment authorization envelopes', () {
      final result = PaymentIntentResult.fromJson({
        'paymentIntent': {
          'reference': 'pay_ref_1',
          'status': 'pending',
          'provider': 'paystack',
          'amount': 5000,
          'currency': 'NGN',
          'providerPayload': {
            'authorization_url': 'https://checkout.example/pay_ref_1',
          },
        },
      });

      expect(result.reference, 'pay_ref_1');
      expect(result.provider, PaymentProviderChoice.paystack);
      expect(result.authorizationUrl, 'https://checkout.example/pay_ref_1');
    });

    test('parses payment status from transaction envelope', () {
      final status = PaymentTransactionStatus.fromJson({
        'transaction': {
          'reference': 'pay_ref_2',
          'status': 'success',
          'provider': 'korapay',
        },
      });

      expect(status.reference, 'pay_ref_2');
      expect(status.status, 'success');
      expect(status.provider, PaymentProviderChoice.korapay);
    });

    test('parses consultation booking envelope', () {
      final booking = ConsultationBooking.fromJson({
        'consultation': {
          'id': 'consult_1',
          'status': 'payment_pending',
          'patientId': 'patient_1',
          'professionalId': 'provider_1',
          'amount': 7500,
          'currency': 'NGN',
        },
      });

      expect(booking.id, 'consult_1');
      expect(booking.status, 'payment_pending');
      expect(booking.amount, 7500);
    });
  });
}
