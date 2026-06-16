import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/admin/data/admin_economy_repository.dart';
import 'package:lifenest_mobile/features/admin/screens/admin_economy_screen.dart';
import 'package:lifenest_mobile/features/analytics/data/economy_analytics_repository.dart';
import 'package:lifenest_mobile/features/analytics/screens/creator_dashboard_screen.dart';
import 'package:lifenest_mobile/features/live/data/live_room_controls_repository.dart';
import 'package:lifenest_mobile/features/live/screens/live_room_controls_screen.dart';
import 'package:lifenest_mobile/features/rooms/data/room_access_repository.dart';
import 'package:lifenest_mobile/features/rooms/screens/room_access_paywall.dart';
import 'package:lifenest_mobile/features/subscriptions/data/subscription_repository.dart';
import 'package:lifenest_mobile/features/subscriptions/screens/subscription_management_screen.dart';

void main() {
  testWidgets('creator dashboard renders revenue metrics', (tester) async {
    final api = _RouterApiClient(
      getRoutes: {
        '/analytics/economy/creator': {
          'range': 'lifetime',
          'revenue': 1500,
          'tips': {'count': 3, 'amount': 1050},
          'boosts': {'ngn': 600, 'coins': 300},
          'subscriptionEarnings': 600,
          'roomEarnings': 200,
          'withdrawals': 1000,
          'coinsEarned': 300,
        },
      },
    );
    await tester.pumpWidget(
      MaterialApp(
        home: CreatorDashboardScreen(
          repository: EconomyAnalyticsRepository(api),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Revenue'), findsOneWidget);
    expect(find.text('NGN 1500.00'), findsOneWidget);
  });

  testWidgets('admin economy renders treasury and provider toggles', (tester) async {
    final api = _RouterApiClient(
      getRoutes: {
        '/admin/economy': {
          'tipCommissionPercent': 40,
          'coinConversionRate': 0.8,
          'coinConversionFeePercent': 10,
          'postingFees': {'PHOTO': 50, 'VIDEO': 100, 'FEATURED': 500},
          'providers': {
            'defaultProvider': 'paystack',
            'autoFailover': true,
            'paystackEnabled': true,
            'korapayEnabled': true,
          },
        },
        '/admin/treasury': {
          'totalTreasury': 50000,
          'creatorLiabilities': 10000,
          'pendingPayouts': 5000,
          'availableBalance': 45000,
          'withdrawnBalance': 0,
          'currency': 'NGN',
        },
      },
    );
    await tester.pumpWidget(
      MaterialApp(home: AdminEconomyScreen(repository: AdminEconomyRepository(api))),
    );
    await tester.pumpAndSettle();
    expect(find.text('Paystack enabled'), findsOneWidget);
    expect(find.text('Available: NGN 45000.00'), findsOneWidget);
  });

  testWidgets('subscription management lists and cancels', (tester) async {
    final api = _RouterApiClient(
      getRoutes: {
        '/subscriptions': [
          {
            'id': 'sub-1',
            'creatorId': 'creator-1',
            'tier': 'monthly',
            'status': 'active',
            'amount': 1000,
            'accessGranted': true,
          },
        ],
      },
      postRoutes: {
        '/subscriptions/sub-1/cancel': {
          'id': 'sub-1',
          'creatorId': 'creator-1',
          'status': 'cancelled',
        },
      },
    );
    await tester.pumpWidget(
      MaterialApp(
        home: SubscriptionManagementScreen(
          repository: SubscriptionRepository(api),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Creator creator-1'), findsOneWidget);
    expect(find.text('Cancel'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(api.postPaths, contains('/subscriptions/sub-1/cancel'));
  });

  testWidgets('room paywall shows buy CTA for one-time rooms', (tester) async {
    final api = _RouterApiClient();
    await tester.pumpWidget(
      MaterialApp(
        home: RoomAccessPaywall(
          repository: RoomAccessRepository(api),
          roomId: 'room-1',
          accessType: RoomAccessTypes.oneTime,
          priceNgn: 2500,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('Buy access'), findsOneWidget);
    expect(find.text('Paid room'), findsOneWidget);
  });

  testWidgets('live controls host can approve a queued raise hand', (tester) async {
    final api = _RouterApiClient(
      getRoutes: {
        '/rooms/room-1/stage/requests': [
          {'id': 'req-1', 'userId': 'fan-1', 'requestType': 'audio', 'status': 'requested'},
        ],
      },
      postRoutes: {'': const {}},
    );
    await tester.pumpWidget(
      MaterialApp(
        home: LiveRoomControlsScreen(
          repository: LiveRoomControlsRepository(api),
          roomId: 'room-1',
          hostId: 'host-1',
          isHost: true,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('fan-1'), findsOneWidget);
    await tester.tap(find.byTooltip('Approve'));
    await tester.pumpAndSettle();
    expect(
      api.postPaths.any((p) => p.contains('/stage/requests/req-1/approve')),
      isTrue,
    );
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
