import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/storefronts/data/storefront_cart_repository.dart';
import 'package:lifenest_mobile/features/storefronts/ui/member_checkout_screen.dart';
import 'package:lifenest_mobile/features/storefronts/ui/product_detail_screen.dart';
import 'package:lifenest_mobile/features/wallet/data/payment_intent_repository.dart';

void main() {
  test('a paid order payload is not settled without an explicit settlement flag', () {
    final order = StorefrontOrderSnapshot.fromJson({
      'id': 'order-1',
      'status': 'paid',
      'settlement': {
        'platformAmount': 40,
        'merchantAmount': 60,
      },
    });

    expect(order.status, 'paid');
    expect(order.paymentSettled, isFalse);
  });

  testWidgets('checkout does not claim paid from an unsettled intent', (tester) async {
    tester.view.physicalSize = const Size(800, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final carts = _Carts(
      const StorefrontOrderSnapshot(
        id: 'order-1',
        storefrontId: 'store-1',
        customerId: 'account-1',
        status: 'paid',
        currency: 'NGN',
        subtotalAmount: 1000,
        logisticsFee: 0,
        totalAmount: 1000,
        items: [],
        fulfillmentType: 'pickup',
        logisticsStatus: 'not_started',
      ),
    );
    final payments = _ScriptedPayments(
      const PaymentIntentRecord(
        status: 'paid',
        reference: 'LN-unsettled',
        settled: false,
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

    expect(payments.creates, 1);
    expect(carts.checkouts, 1);
    expect(find.text('Payment paid'), findsNothing);
    expect(find.text('Payment not settled'), findsOneWidget);
    expect(find.textContaining('not marked paid'), findsOneWidget);
    expect(find.textContaining('without settlement'), findsWidgets);
  });

  testWidgets('live product detail does not render therapeutic demo products', (tester) async {
    final carts = _TherapeuticCatalog();
    await tester.pumpWidget(
      MaterialApp(
        home: ProductDetailScreen(
          productId: 'malaria-wellness-blend',
          repository: carts,
          customerId: 'account-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Product unavailable'), findsOneWidget);
    expect(find.text('Malaria Wellness Blend'), findsNothing);
    expect(find.text('Weight Loss Herbs'), findsNothing);
    expect(find.text('Immune Booster'), findsNothing);
    expect(find.textContaining('malaria recovery'), findsNothing);
    expect(find.textContaining('burn fat'), findsNothing);
    expect(find.textContaining('fight infection'), findsNothing);
  });

  testWidgets('live product detail still shows a real catalog product', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: ProductDetailScreen(
          productId: 'bitter-leaf',
          repository: _TherapeuticCatalog(),
          customerId: 'account-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Bitter leaf tea'), findsWidgets);
    expect(find.text('Malaria Wellness Blend'), findsNothing);
    expect(find.text('Product unavailable'), findsNothing);
  });

  testWidgets('a therapeutic demo name is not shown from an initial record', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: ProductDetailScreen(
          productId: 'custom-id',
          initialProduct: ProductDetailRecord(
            id: 'custom-id',
            name: 'Immune Booster',
            claim: 'Strengthens immunity and helps the body fight infection.',
            price: 5400,
            currency: 'NGN',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Product unavailable'), findsOneWidget);
    expect(find.text('Immune Booster'), findsNothing);
    expect(find.textContaining('fight infection'), findsNothing);
  });
}

class _ScriptedPayments extends PaymentIntentRepository {
  _ScriptedPayments(this.intent)
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final PaymentIntentRecord intent;
  int creates = 0;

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
    return intent;
  }
}

class _Carts extends StorefrontCartRepository {
  _Carts(this.order) : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final StorefrontOrderSnapshot order;
  int checkouts = 0;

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
    return order;
  }

  @override
  Future<StorefrontOrderSnapshot> attachPaymentReference({
    required String orderId,
    required String paymentReference,
  }) async {
    return order;
  }

  @override
  Future<StorefrontOrderSnapshot> cancelPendingOrder(String orderId) async {
    return order;
  }
}

class _TherapeuticCatalog extends StorefrontCartRepository {
  _TherapeuticCatalog() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<List<StorefrontSummary>> listStorefronts({String? district}) async {
    return const [
      StorefrontSummary(id: 'herbal', name: 'Herbal stall', district: 'herbalnest'),
    ];
  }

  @override
  Future<List<StorefrontCatalogItem>> listCatalog(String storefrontId) async {
    return const [
      StorefrontCatalogItem(
        id: 'malaria-wellness-blend',
        name: 'Malaria Wellness Blend',
        price: 8500,
        currency: 'NGN',
        description: 'Supports malaria recovery, eases fever, and helps the body clear the illness.',
        storefrontId: 'herbal',
      ),
      StorefrontCatalogItem(
        id: 'weight-loss-herbs',
        name: 'Weight Loss Herbs',
        price: 6200,
        currency: 'NGN',
        description: 'Helps burn fat and supports steady weight loss.',
        storefrontId: 'herbal',
      ),
      StorefrontCatalogItem(
        id: 'immune-booster',
        name: 'Immune Booster',
        price: 5400,
        currency: 'NGN',
        description: 'Strengthens immunity and helps the body fight infection.',
        storefrontId: 'herbal',
      ),
      StorefrontCatalogItem(
        id: 'bitter-leaf',
        name: 'Bitter leaf tea',
        price: 20,
        currency: 'NGN',
        description: 'Listed as a tea.',
        storefrontId: 'herbal',
      ),
    ];
  }
}
