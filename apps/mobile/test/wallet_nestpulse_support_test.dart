import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/features/wallet/data/wallet_repository.dart';
import 'package:lifenest_mobile/features/wallet/wallet_screen.dart';

void main() {
  test(
    'maps NestPulse appreciation support into a wallet settlement request',
    () {
      const intent = WalletSupportIntent.appreciation(
        recipientId: 'creator-1',
        amount: 1500,
        label: 'Quick appreciation',
        message: 'Helpful pulse.',
        metadata: <String, Object?>{'pulseId': 'pulse-9'},
      );

      final request = intent.toSettlementRequest(reference: 'support-123');
      final json = request.toJson();

      expect(json['amount'], 1500);
      expect(json['recipientId'], 'creator-1');
      expect(json['recipientType'], WalletAccountTypes.creator);
      expect(json['reference'], 'support-123');
      expect(json['currency'], 'NGN');
      expect(json['purpose'], 'tip');
      expect(json['metadata'], <String, Object?>{
        'supportSurface': 'nestpulse',
        'supportLabel': 'Quick appreciation',
        'message': 'Helpful pulse.',
        'pulseId': 'pulse-9',
      });
    },
  );

  test('maps NestPulse boost support into a boost settlement request', () {
    const intent = WalletSupportIntent.boost(
      recipientId: 'creator-2',
      amount: 5000,
      label: 'Visibility support',
    );

    final json = intent.toSettlementRequest().toJson();

    expect(json['purpose'], 'boost');
    expect(json['metadata'], <String, Object?>{
      'supportSurface': 'nestpulse',
      'supportLabel': 'Visibility support',
    });
  });

  testWidgets('wallet screen surfaces NestPulse appreciation presets', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: WalletScreen()));

    expect(find.text('Wallet balance unavailable'), findsOneWidget);
    expect(find.text('NGN 240,000'), findsNothing);
    expect(find.text('Available Balance'), findsNothing);
    expect(find.text('NestPulse support'), findsOneWidget);
    expect(
      find.text(
        'These presets are labels. This screen does not send appreciation or charge a wallet.',
      ),
      findsOneWidget,
    );
    expect(find.text('Quick appreciation'), findsOneWidget);
    expect(find.text('Creator appreciation'), findsOneWidget);
    expect(find.text('Sustained appreciation'), findsOneWidget);
    expect(
      find.byKey(const ValueKey('wallet-support-tip-1000')),
      findsOneWidget,
    );
    expect(
      find.byKey(const ValueKey('wallet-support-tip-5000')),
      findsOneWidget,
    );
  });
}
