import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/districts/data/district_home_repository.dart';
import 'package:lifenest_mobile/features/herbalnest/screens/herbal_market_screen.dart';
import 'package:lifenest_mobile/features/nextgen/ui/parent_guardian_consent_screen.dart';
import 'package:lifenest_mobile/features/profile/data/member_profile_repository.dart';
import 'package:lifenest_mobile/features/storefronts/data/storefront_cart_repository.dart';
import 'package:lifenest_mobile/features/storefronts/ui/member_checkout_screen.dart';
import 'package:lifenest_mobile/features/wallet/data/payment_intent_repository.dart';
import 'package:lifenest_mobile/features/wallet/data/wallet_repository.dart';
import 'package:lifenest_mobile/features/wallet/ui/wallet_route_screens.dart';

void main() {
  test('district home paths use the Nest district contract', () {
    expect(
      LifeNestApiEndpoints.districtHome('nextgen'),
      '/districts/nextgen/home',
    );
    expect(
      LifeNestApiEndpoints.districtHome('vively'),
      '/districts/vively/home',
    );
    expect(
      DistrictHomeRepository.districtIdFromHomePath(
        DistrictHomeRepository.fitCircleHomePath,
      ),
      'fitcircle',
    );
    expect(
      DistrictHomeRepository.districtIdFromHomePath(
        DistrictHomeRepository.thriveMenHomePath,
      ),
      'thrivemen',
    );
  });

  testWidgets('add money does not credit an unpaid or unavailable intent', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final wallet = _SpyWallet();
    final payments = _ScriptedPayments(
      const PaymentIntentRecord(
        status: 'initialized',
        reference: 'LN-1',
        authorizationUrl: 'https://checkout.paystack.com/LN-1',
      ),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: AddMoneyScreen(
          walletRepository: wallet,
          payments: payments,
          accountId: 'account-1',
          providerCode: 'korapay',
        ),
      ),
    );
    await tester.enterText(find.byKey(const ValueKey('add-money-amount')), '1500');
    await tester.tap(find.byKey(const ValueKey('add-money-continue')));
    await tester.pumpAndSettle();

    expect(payments.creates, 1);
    expect(wallet.credits, 0);
    expect(find.text('Payment not completed'), findsOneWidget);
    expect(find.textContaining('No wallet credit'), findsOneWidget);
    expect(find.text('Wallet credit recorded'), findsNothing);
  });

  testWidgets('add money shows a Nest credit only when the intent is paid', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final wallet = _SpyWallet();
    final payments = _ScriptedPayments(
      const PaymentIntentRecord(
        status: 'paid',
        reference: 'LN-paid',
        walletCredited: true,
      ),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: AddMoneyScreen(
          walletRepository: wallet,
          payments: payments,
          accountId: 'account-1',
          providerCode: 'paystack',
        ),
      ),
    );
    await tester.enterText(find.byKey(const ValueKey('add-money-amount')), '800');
    await tester.tap(find.byKey(const ValueKey('add-money-continue')));
    await tester.pumpAndSettle();

    expect(wallet.credits, 0);
    expect(find.text('Wallet credit recorded'), findsOneWidget);
  });

  testWidgets('checkout does not place an order when the intent is unavailable', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final carts = _Carts();
    final payments = _ScriptedPayments(
      PaymentIntentRecord.unavailable(
        'Payment provider secrets are not configured. No charge was made and the wallet was not credited.',
      ),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: MemberCheckoutScreen(
          repository: carts,
          payments: payments,
          customerId: 'account-1',
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Place order'));
    await tester.pumpAndSettle();

    // Order is created then cancelled when payment cannot start — no lasting paid order.
    expect(carts.checkouts, 1);
    expect(carts.cancels, 1);
    expect(payments.providers, ['korapay']);
    expect(find.text('Payment unavailable'), findsWidgets);
    expect(find.textContaining('not placed'), findsOneWidget);
    expect(find.text('Payment paid'), findsNothing);
    expect(find.text('Wallet credit recorded'), findsNothing);
  });

  testWidgets('checkout sends the selected Paystack or Korapay provider code', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final carts = _Carts();
    final payments = _ScriptedPayments(
      PaymentIntentRecord.unavailable('Provider fixture blocked settlement.'),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: MemberCheckoutScreen(
          repository: carts,
          payments: payments,
          customerId: 'account-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('checkout-provider-korapay')), findsOneWidget);
    expect(find.byKey(const ValueKey('checkout-provider-paystack')), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('checkout-provider-paystack')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Place order'));
    await tester.pumpAndSettle();
    expect(payments.providers, ['paystack']);

    await tester.tap(find.byKey(const ValueKey('checkout-provider-korapay')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Place order'));
    await tester.pumpAndSettle();
    expect(payments.providers, ['paystack', 'korapay']);
  });

  testWidgets('herbal catalog keeps pharmacy and demo products out', (
    tester,
  ) async {
    final carts = _HerbalStores();
    await tester.pumpWidget(
      MaterialApp(home: HerbalNestHomeScreen(repository: carts)),
    );
    await tester.pumpAndSettle();

    expect(carts.districtQuery, 'herbalnest');
    expect(find.text('Bitter leaf tea'), findsOneWidget);
    expect(find.text('Pharmacy tonic'), findsNothing);
    expect(find.text('Malaria Wellness Blend'), findsNothing);
    expect(find.text('Herbal district'), findsOneWidget);
  });

  testWidgets('herbal catalog error is an empty offline state', (tester) async {
    await tester.pumpWidget(
      MaterialApp(home: HerbalNestHomeScreen(repository: _FailingStores())),
    );
    await tester.pumpAndSettle();

    expect(find.text('Offline fallback'), findsOneWidget);
    expect(find.byKey(const ValueKey('herbal-catalog-empty')), findsOneWidget);
    expect(find.text('Malaria Wellness Blend'), findsNothing);
    expect(find.text('Weight Loss Herbs'), findsNothing);
  });

  testWidgets('parent review saves on the profile and stays optional', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final profiles = _Profiles();
    await tester.pumpWidget(
      MaterialApp(
        home: ParentGuardianConsentScreen(
          accountId: 'user-1',
          profiles: profiles,
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('parent-review-preference')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('parent-review-save')));
    await tester.pumpAndSettle();

    expect(profiles.updates, 1);
    expect(profiles.requested, isTrue);
    expect(find.text('Preference saved'), findsOneWidget);
    expect(find.textContaining('not legal consent'), findsWidgets);
    expect(find.textContaining('closed'), findsNothing);
  });

  testWidgets('parent review without an account is not saved', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(home: ParentGuardianConsentScreen()),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('not saved until an account'), findsOneWidget);
    expect(find.byKey(const ValueKey('parent-review-save')), findsNothing);
    expect(find.textContaining('closed'), findsNothing);
  });
}

class _SpyWallet extends WalletRepository {
  _SpyWallet() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  int credits = 0;

  @override
  Future<WalletLedgerEntry> credit(
    String accountId, {
    required num amount,
    String reason = 'manual_credit',
    Map<String, Object?>? metadata,
  }) async {
    credits += 1;
    throw StateError('client credit should not run');
  }
}

class _ScriptedPayments extends PaymentIntentRepository {
  _ScriptedPayments(this.intent)
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final PaymentIntentRecord intent;
  int creates = 0;
  final List<String> providers = <String>[];

  @override
  Future<PaymentIntentRecord> createIntent({
    required num amount,
    required String provider,
    required String purpose,
    String? currency,
    String? recipientType,
    String? recipientId,
    String? email,
    Map<String, Object?>? metadata,
  }) async {
    creates += 1;
    providers.add(provider);
    return intent;
  }
}

class _Carts extends StorefrontCartRepository {
  _Carts() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  int checkouts = 0;
  int cancels = 0;

  @override
  Future<List<StorefrontSummary>> listStorefronts({String? district}) async {
    return const [
      StorefrontSummary(id: 'store-1', name: 'Herbal stall', district: 'herbalnest'),
    ];
  }

  @override
  Future<StorefrontCartSnapshot> getCart({
    required String storefrontId,
    required String customerId,
    required String storeName,
  }) async {
    return const StorefrontCartSnapshot(
      storefrontId: 'store-1',
      storeName: 'Herbal stall',
      currency: 'NGN',
      subtotalAmount: 1000,
      items: [
        StorefrontCartLine(
          productId: 'leaf',
          name: 'Bitter leaf',
          quantity: 1,
          unitPrice: 1000,
          lineTotal: 1000,
        ),
      ],
    );
  }

  @override
  Future<StorefrontOrderSnapshot> checkout({
    required String storefrontId,
    required String customerId,
    String? fulfillmentType,
    String? deliveryAddress,
    num? logisticsFee,
    String? prescriptionId,
    String? paymentReference,
  }) async {
    checkouts += 1;
    return const StorefrontOrderSnapshot(
      id: 'order-1',
      storefrontId: 'store-1',
      customerId: 'account-1',
      status: 'pending_payment',
      currency: 'NGN',
      subtotalAmount: 1000,
      logisticsFee: 0,
      totalAmount: 1000,
      items: [],
      fulfillmentType: '',
      logisticsStatus: '',
    );
  }

  @override
  Future<StorefrontOrderSnapshot> attachPaymentReference({
    required String orderId,
    required String paymentReference,
  }) async {
    return const StorefrontOrderSnapshot(
      id: 'order-1',
      storefrontId: 'store-1',
      customerId: 'account-1',
      status: 'pending_payment',
      currency: 'NGN',
      subtotalAmount: 1000,
      logisticsFee: 0,
      totalAmount: 1000,
      items: [],
      fulfillmentType: '',
      logisticsStatus: '',
    );
  }

  @override
  Future<StorefrontOrderSnapshot> cancelPendingOrder(String orderId) async {
    cancels += 1;
    return const StorefrontOrderSnapshot(
      id: 'order-1',
      storefrontId: 'store-1',
      customerId: 'account-1',
      status: 'cancelled',
      currency: 'NGN',
      subtotalAmount: 1000,
      logisticsFee: 0,
      totalAmount: 1000,
      items: [],
      fulfillmentType: '',
      logisticsStatus: '',
    );
  }
}

class _HerbalStores extends StorefrontCartRepository {
  _HerbalStores() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  String? districtQuery;

  @override
  Future<List<StorefrontSummary>> listStorefronts({String? district}) async {
    districtQuery = district;
    final stores = const [
      StorefrontSummary(id: 'pharmacy', name: 'LifeNest Pharmacy', district: 'medsphere'),
      StorefrontSummary(id: 'herbal', name: 'Herbal stall', district: 'herbalnest'),
    ];
    if (district == null || district.isEmpty) {
      return stores;
    }
    return stores.where((store) => store.district == district).toList();
  }

  @override
  Future<List<StorefrontCatalogItem>> listCatalog(String storefrontId) async {
    if (storefrontId == 'pharmacy') {
      return const [
        StorefrontCatalogItem(
          id: 'tonic',
          name: 'Pharmacy tonic',
          price: 10,
          currency: 'NGN',
          storefrontId: 'pharmacy',
        ),
      ];
    }
    return const [
      StorefrontCatalogItem(
        id: 'tea',
        name: 'Bitter leaf tea',
        price: 20,
        currency: 'NGN',
        description: 'Listed as a tea.',
        storefrontId: 'herbal',
      ),
    ];
  }
}

class _FailingStores extends StorefrontCartRepository {
  _FailingStores() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<List<StorefrontSummary>> listStorefronts({String? district}) async {
    throw StateError('catalog down');
  }
}

class _Profiles extends MemberProfileRepository {
  _Profiles() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  bool requested = false;
  int updates = 0;

  @override
  Future<MemberProfile> getProfile(String userId) async {
    return MemberProfile(
      id: userId,
      displayName: 'Ada',
      safetyConsentAccepted: false,
      parentGuardianReviewRequested: requested,
    );
  }

  @override
  Future<MemberProfile> updateProfile(
    String userId, {
    String? displayName,
    String? bio,
    bool? safetyConsentAccepted,
    bool? parentGuardianReviewRequested,
  }) async {
    updates += 1;
    requested = parentGuardianReviewRequested ?? requested;
    return MemberProfile(
      id: userId,
      displayName: 'Ada',
      safetyConsentAccepted: false,
      parentGuardianReviewRequested: requested,
    );
  }
}
