import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/wallet/data/wallet_repository.dart';
import 'package:lifenest_mobile/features/wallet/ui/wallet_route_screens.dart';

void main() {
  test('wallet credit waits for a paid intent that Nest already credited', () {
    expect(
      walletAddMoneyMayCreditOrSettle(
        paymentStatus: 'initialized',
        walletCredited: false,
      ),
      isFalse,
    );
    expect(
      walletAddMoneyMayCreditOrSettle(
        paymentStatus: 'paid',
        walletCredited: false,
      ),
      isFalse,
    );
    expect(
      walletAddMoneyMayCreditOrSettle(
        paymentStatus: 'unavailable',
        walletCredited: true,
      ),
      isFalse,
    );
    expect(
      walletAddMoneyMayCreditOrSettle(
        paymentStatus: 'paid',
        walletCredited: true,
      ),
      isTrue,
    );
  });

  test('appreciation filter keeps tip lines and drops other ledger lines', () {
    expect(ledgerEntryIsAppreciation(_entry(reason: 'tip')), isTrue);
    expect(
      ledgerEntryIsAppreciation(
        _entry(
          reason: 'member_support',
          metadata: const {'purpose': 'appreciation'},
        ),
      ),
      isTrue,
    );
    expect(ledgerEntryIsAppreciation(_entry(reason: 'member_support')), isFalse);
    expect(ledgerEntryIsAppreciation(_entry(reason: 'payout')), isFalse);
  });

  testWidgets('add money keeps Korapay and Paystack as labels only', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final wallet = _SpyWallet();

    await tester.pumpWidget(
      MaterialApp(
        home: AddMoneyScreen(
          walletRepository: wallet,
          accountId: 'account-1',
          providerCode: 'korapay',
        ),
      ),
    );

    expect(find.text('Korapay'), findsOneWidget);
    expect(find.text('Paystack'), findsOneWidget);
    expect(find.text('Payment unavailable'), findsOneWidget);

    await tester.enterText(find.byKey(const ValueKey('add-money-amount')), '1500');
    await tester.tap(find.byKey(const ValueKey('add-money-continue')));
    await tester.pumpAndSettle();

    expect(wallet.credits, 0);
    expect(wallet.settlements, 0);
    expect(
      find.textContaining('No wallet credit or settlement was recorded.'),
      findsOneWidget,
    );
    expect(find.text('Wallet credit recorded'), findsNothing);
  });

  testWidgets('payment status does not invent success for a missing payment', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: PaymentStatusScreen(
          paymentId: 'pay_missing',
          walletRepository: _SpyWallet(),
          accountId: 'account-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Payment unavailable'), findsOneWidget);
    expect(find.textContaining('not marked successful'), findsOneWidget);
    expect(find.text('Payment successful'), findsNothing);
  });

  testWidgets('transaction detail reads the matching ledger line', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: TransactionDetailScreen(
          transactionId: 'ledger-tip',
          walletRepository: _SpyWallet(),
          accountId: 'account-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('25.0 NGN'), findsOneWidget);
    expect(find.textContaining('tip'), findsWidgets);
    expect(find.text('42.5 NGN'), findsNothing);
  });

  testWidgets('appreciation history lists tip ledger lines only', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: TipsHistoryScreen(
          walletRepository: _SpyWallet(),
          accountId: 'account-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('25.0 NGN'), findsOneWidget);
    expect(find.text('42.5 NGN'), findsNothing);
  });

  testWidgets('payout review shows the stored status', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: PayoutReviewStatusScreen(
          payoutId: 'payout-1',
          walletRepository: _SpyWallet(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('requested'), findsWidgets);
    expect(find.text('Approved'), findsNothing);
    expect(find.text('paid'), findsNothing);
  });
}

WalletLedgerEntry _entry({
  String id = 'ledger-1',
  String reason = 'member_support',
  double amount = 10,
  Map<String, Object?>? metadata,
}) {
  return WalletLedgerEntry(
    id: id,
    sequence: 1,
    accountId: 'account-1',
    accountType: WalletAccountTypes.customer,
    direction: 'credit',
    amount: amount,
    currency: 'NGN',
    balanceAfter: amount,
    reference: 'ref-$id',
    reason: reason,
    previousHash: '0',
    hash: '1',
    createdAt: '2026-12-04T00:00:00.000Z',
    metadata: metadata,
  );
}

class _SpyWallet extends WalletRepository {
  _SpyWallet() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  int credits = 0;
  int settlements = 0;

  @override
  Future<List<WalletLedgerEntry>> getLedger(String accountId) async {
    return [
      _entry(id: 'ledger-balance', reason: 'member_support', amount: 42.5),
      _entry(id: 'ledger-tip', reason: 'tip', amount: 25),
    ];
  }

  @override
  Future<WalletLedgerEntry> credit(
    String accountId, {
    required num amount,
    String reason = 'manual_credit',
    Map<String, Object?>? metadata,
  }) async {
    credits += 1;
    return _entry(id: 'credit-1', reason: reason, amount: amount.toDouble());
  }

  @override
  Future<WalletSettlementResult> settlePayment(
    WalletSettlementRequest request,
  ) async {
    settlements += 1;
    throw StateError('settlement should not run from add money');
  }

  @override
  Future<WalletPayout?> getPayout(String payoutId) async {
    final entry = _entry(id: 'ledger-payout', reason: 'payout', amount: 20);
    return WalletPayout(
      id: payoutId,
      reference: 'payout-ref-1',
      accountId: 'account-1',
      accountType: WalletAccountTypes.customer,
      amount: 20,
      currency: 'NGN',
      status: WalletPayoutStatuses.requested,
      requestedAt: '2026-12-04T00:00:00.000Z',
      updatedAt: '2026-12-04T00:00:00.000Z',
      ledgerEntry: entry,
      history: const [
        WalletPayoutHistoryEntry(
          status: WalletPayoutStatuses.requested,
          at: '2026-12-04T00:00:00.000Z',
        ),
      ],
    );
  }
}
