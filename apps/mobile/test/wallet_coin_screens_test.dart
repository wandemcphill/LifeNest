import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/coins/data/coin_repository.dart';
import 'package:lifenest_mobile/features/coins/screens/coin_conversion_screen.dart';
import 'package:lifenest_mobile/features/wallet/data/wallet_repository.dart';
import 'package:lifenest_mobile/features/wallet/screens/withdraw_screen.dart';

void main() {
  testWidgets('withdraw screen submits an amount and reports status', (tester) async {
    final api = _RouterApiClient(
      getRoutes: {'/payouts': const <Object?>[]},
      postRoutes: {
        '/withdrawals': {'success': true, 'status': 'processing', 'amount': 5000},
      },
    );
    await tester.pumpWidget(
      MaterialApp(
        home: WithdrawScreen(
          repository: WalletRepository(api),
          accountId: 'creator-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), '5000');
    await tester.tap(find.widgetWithText(FilledButton, 'Withdraw to bank'));
    await tester.pumpAndSettle();

    expect(api.postPaths.any((p) => p.contains('/withdrawals')), isTrue);
    expect(find.textContaining('on the way to your bank'), findsOneWidget);
  });

  testWidgets('coin conversion shows a quote then converts', (tester) async {
    final api = _RouterApiClient(
      getRoutes: {
        '/coins/conversions/quote': {
          'coins': 1000,
          'rate': 0.8,
          'feePercent': 10,
          'grossAmount': 800,
          'feeAmount': 80,
          'netAmount': 720,
          'currency': 'NGN',
        },
      },
      postRoutes: {
        '/coins/conversions': {
          'id': 'conv-1',
          'coins': 1000,
          'netAmount': 720,
          'status': 'succeeded',
        },
      },
    );
    await tester.pumpWidget(
      MaterialApp(home: CoinConversionScreen(repository: CoinRepository(api))),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), '1000');
    await tester.tap(find.widgetWithText(OutlinedButton, 'Get quote'));
    await tester.pumpAndSettle();
    expect(find.textContaining('You receive: NGN 720.00'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Convert to NGN'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Converted 1000 coins'), findsOneWidget);
  });
}

class _RouterApiClient extends ApiClient {
  _RouterApiClient({
    Map<String, Object?> getRoutes = const {},
    Map<String, Object?> postRoutes = const {},
  }) : _getRoutes = getRoutes,
       _postRoutes = postRoutes,
       super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Map<String, Object?> _getRoutes;
  final Map<String, Object?> _postRoutes;
  final List<String> postPaths = [];

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    return _ok(path, _match(_getRoutes, path));
  }

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    postPaths.add(path);
    return _ok(path, _match(_postRoutes, path));
  }

  Object? _match(Map<String, Object?> routes, String path) {
    for (final entry in routes.entries) {
      if (entry.key.isEmpty || path.contains(entry.key)) {
        return entry.value;
      }
    }
    return const <String, Object?>{};
  }

  ApiResponse _ok(String path, Object? body) {
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: body,
      rawBody: '',
    );
  }
}
