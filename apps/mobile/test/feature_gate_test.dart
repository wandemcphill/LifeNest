import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/services/feature_flags_repository.dart';
import 'package:lifenest_mobile/core/widgets/feature_gate.dart';

void main() {
  testWidgets('renders child immediately, then keeps it once the flag resolves true',
      (WidgetTester tester) async {
    final api = _FakeApiClient(getBody: {'ai_assistant': true});
    final repo = FeatureFlagsRepository(api);

    await tester.pumpWidget(
      MaterialApp(
        home: FeatureGate(
          repository: repo,
          flag: LifeNestFeatureFlags.aiAssistant,
          child: const Text('Assistant content'),
        ),
      ),
    );

    // Optimistic render before the flag check resolves.
    expect(find.text('Assistant content'), findsOneWidget);

    await tester.pumpAndSettle();

    expect(find.text('Assistant content'), findsOneWidget);
    expect(find.text('Not available right now'), findsNothing);
  });

  testWidgets('swaps to the locked panel once the flag resolves false',
      (WidgetTester tester) async {
    final api = _FakeApiClient(getBody: {'ai_assistant': false});
    final repo = FeatureFlagsRepository(api);

    await tester.pumpWidget(
      MaterialApp(
        home: FeatureGate(
          repository: repo,
          flag: LifeNestFeatureFlags.aiAssistant,
          child: const Text('Assistant content'),
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('Assistant content'), findsNothing);
    expect(find.text('Not available right now'), findsOneWidget);
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? getBody;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: getBody,
      rawBody: '',
    );
  }
}
