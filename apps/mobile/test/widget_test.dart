import 'package:flutter_test/flutter_test.dart';

import 'package:lifenest_mobile/main.dart';

void main() {
  testWidgets('LifeNestApp boots without throwing', (WidgetTester tester) async {
    await tester.pumpWidget(const LifeNestApp());
    await tester.pump();

    expect(tester.takeException(), isNull);
  });
}
