import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/protected_transactions/data/protected_transactions_repository.dart';
import 'package:lifenest_mobile/features/protected_transactions/ui/protected_transaction_screen.dart';

void main() {
  testWidgets('escrow release code is typed and is not copied from the secret', (
    tester,
  ) async {
    final repository = _FakeProtectedTransactions();
    tester.view.physicalSize = const Size(1200, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        home: EscrowReleaseScreen(
          repository: repository,
          transactionId: 'escrow-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Create release'));
    await tester.pumpAndSettle();

    expect(find.text('654321'), findsOneWidget);
    expect(find.text('Release challenge ready'), findsOneWidget);
    final codeField = tester.widget<TextField>(
      find.byKey(const ValueKey('escrow-release-code')),
    );
    expect(codeField.controller?.text, isEmpty);

    await tester.tap(find.text('Release escrow'));
    await tester.pumpAndSettle();

    expect(repository.releasedCodes, isEmpty);
    expect(find.text('Enter the release code.'), findsOneWidget);
    expect(find.text('Security PIN'), findsNothing);

    await tester.enterText(
      find.byKey(const ValueKey('escrow-release-code')),
      '111111',
    );
    await tester.tap(find.text('Release escrow'));
    await tester.pumpAndSettle();
    expect(find.text('Security PIN'), findsOneWidget);
    expect(repository.releasedCodes, isEmpty);

    await tester.enterText(find.byKey(const ValueKey('security-pin-field')), '2468');
    await tester.tap(find.byKey(const ValueKey('security-pin-confirm')));
    await tester.pumpAndSettle();

    expect(repository.releasedCodes, ['111111']);
    expect(repository.releasedPins, ['2468']);
  });
}

class _FakeProtectedTransactions extends ProtectedTransactionsRepository {
  _FakeProtectedTransactions()
    : super(ApiClient(baseUri: Uri.parse('https://api.lifenest.test')));

  final releasedCodes = <String>[];
  final releasedPins = <String?>[];

  @override
  Future<EscrowReleaseChallenge> createReleaseChallenge(
    String id, {
    String method = 'pin',
  }) async {
    return const EscrowReleaseChallenge(
      id: 'challenge-1',
      method: 'pin',
      expiresAt: '2026-12-09T12:00:00.000Z',
      secret: '654321',
      qrPayload: null,
    );
  }

  @override
  Future<JsonMap> release(
    String id, {
    required String challengeId,
    required String code,
    String method = 'pin',
    String? idempotencyKey,
    String? pin,
  }) async {
    releasedCodes.add(code);
    releasedPins.add(pin);
    return const <String, Object?>{'id': 'escrow-1', 'status': 'released'};
  }
}
