import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/features/wave4/ui/commerce_creator_shells.dart';

void main() {
  Future<void> pumpShell(WidgetTester tester) async {
    tester.view.physicalSize = const Size(1200, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      const MaterialApp(home: Wave4CommerceCreatorShell()),
    );
    await tester.pump();
  }

  testWidgets('renders Wave 4 creator commerce sections and states', (
    tester,
  ) async {
    await pumpShell(tester);

    expect(find.text('Wave 4 Creator Commerce'), findsOneWidget);
    expect(find.text('Creator Dashboard'), findsOneWidget);
    expect(find.text('Creator Analytics'), findsOneWidget);

    final mainScroll = find.byType(Scrollable).first;

    await tester.scrollUntilVisible(
      find.text('Wallet And Payment States'),
      700,
      scrollable: mainScroll,
    );
    expect(find.text('Korapay'), findsWidgets);
    expect(find.text('Paystack'), findsWidgets);
    expect(find.text('Payment loading'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Appreciation Flow'),
      700,
      scrollable: mainScroll,
    );
    expect(find.text('Appreciate'), findsOneWidget);
    expect(
      find.text('Appreciation locked until KYC is approved'),
      findsOneWidget,
    );

    await tester.scrollUntilVisible(
      find.text('Cart And Checkout'),
      900,
      scrollable: mainScroll,
    );
    expect(find.text('Storefronts'), findsOneWidget);
    expect(find.text('Product Listing'), findsOneWidget);
    expect(find.text('Pay with Paystack'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Explicit Preview States'),
      900,
      scrollable: mainScroll,
    );
    expect(find.text('Loading state'), findsOneWidget);
    expect(find.text('Payment empty state'), findsOneWidget);
    expect(find.text('No payouts yet'), findsOneWidget);
    expect(find.text('Payment sync error'), findsOneWidget);
    expect(find.text('Offline payment state'), findsOneWidget);
    expect(find.text('Creator tools locked'), findsOneWidget);
    expect(find.text('KYC review pending'), findsOneWidget);
  });

  test('store surfaces do not expose appreciation controls', () {
    final source = File(
      'lib/features/wave4/ui/commerce_creator_shells.dart',
    ).readAsStringSync();
    final storeStart = source.indexOf('class _StorefrontSection');
    final stateStart = source.indexOf('class _StateGallerySection');

    expect(storeStart, isNonNegative);
    expect(stateStart, greaterThan(storeStart));

    final storeFlowSource = source.substring(storeStart, stateStart);

    expect(storeFlowSource, isNot(contains('Appreciate')));
    expect(storeFlowSource, isNot(contains('Appreciation Flow')));
  });
}
