import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/admin/data/admin_economy_repository.dart';
import 'package:lifenest_mobile/features/analytics/data/economy_analytics_repository.dart';
import 'package:lifenest_mobile/features/live/data/live_room_controls_repository.dart';
import 'package:lifenest_mobile/features/rooms/data/room_access_repository.dart';
import 'package:lifenest_mobile/features/subscriptions/data/subscription_repository.dart';

void main() {
  test('creator dashboard sends range and parses nested totals', () async {
    final api = _FakeApiClient(
      getBody: {
        'range': 'weekly',
        'revenue': 1500,
        'tips': {'count': 3, 'amount': 1050},
        'boosts': {'ngn': 600, 'coins': 300},
        'subscriptionEarnings': 600,
        'roomEarnings': 200,
        'withdrawals': 1000,
        'coinsEarned': 300,
      },
    );
    final repo = EconomyAnalyticsRepository(api);
    final data = await repo.creatorDashboard(range: AnalyticsRanges.weekly);

    expect(api.lastGetPath, LifeNestApiEndpoints.analyticsEconomyCreator);
    expect(api.lastGetQuery?['range'], 'weekly');
    expect(data.range, 'weekly');
    expect(data.tipCount, 3);
    expect(data.boostNgn, 600);
    expect(data.coinsEarned, 300);
  });

  test('admin economy settings parse providers + posting fees', () async {
    final api = _FakeApiClient(
      getBody: {
        'tipCommissionPercent': 40,
        'coinConversionRate': 0.8,
        'coinConversionFeePercent': 10,
        'postingFees': {'PHOTO': 50, 'VIDEO': 100, 'FEATURED': 500},
        'providers': {
          'defaultProvider': 'korapay',
          'autoFailover': true,
          'paystackEnabled': true,
          'korapayEnabled': false,
        },
      },
    );
    final repo = AdminEconomyRepository(api);
    final settings = await repo.getSettings();

    expect(api.lastGetPath, LifeNestApiEndpoints.adminEconomy);
    expect(settings.defaultProvider, 'korapay');
    expect(settings.korapayEnabled, isFalse);
    expect(settings.postingFees['VIDEO'], 100);
  });

  test('treasury snapshot parses balances', () async {
    final api = _FakeApiClient(
      getBody: {
        'totalTreasury': 50000,
        'creatorLiabilities': 10000,
        'pendingPayouts': 5000,
        'availableBalance': 45000,
        'withdrawnBalance': 0,
        'currency': 'NGN',
      },
    );
    final repo = AdminEconomyRepository(api);
    final treasury = await repo.getTreasury();
    expect(api.lastGetPath, LifeNestApiEndpoints.adminTreasury);
    expect(treasury.availableBalance, 45000);
    expect(treasury.creatorLiabilities, 10000);
  });

  test('subscription cancel posts to the cancel endpoint', () async {
    final api = _FakeApiClient(
      postBody: {'id': 'sub-1', 'creatorId': 'c1', 'status': 'cancelled'},
    );
    final repo = SubscriptionRepository(api);
    final sub = await repo.cancel('sub-1');
    expect(api.lastPostPath, LifeNestApiEndpoints.subscriptionCancel('sub-1'));
    expect(sub.status, 'cancelled');
    expect(sub.isActive, isFalse);
  });

  test('room access purchase posts amount and parses grant', () async {
    final api = _FakeApiClient(
      postBody: {'roomId': 'room-1', 'granted': 'purchase'},
    );
    final repo = RoomAccessRepository(api);
    final grant = await repo.purchaseAccess('room-1', amountNgn: 2500);
    expect(api.lastPostPath, LifeNestApiEndpoints.roomAccessPurchaseEndpoint('room-1'));
    expect(api.lastPostBody?['amountNgn'], 2500);
    expect(grant.granted, 'purchase');
  });

  test('live room boost posts surface + currency and parses shares', () async {
    final api = _FakeApiClient(
      postBody: {
        'reference': 'boost:abc',
        'surface': 'ROOM',
        'currency': 'COINS',
        'amount': 500,
        'creatorShare': 300,
        'platformShare': 200,
      },
    );
    final repo = LiveRoomControlsRepository(api);
    final result = await repo.sendBoost(
      recipientId: 'creator-1',
      roomId: 'room-1',
      amount: 500,
      currency: BoostCurrencies.coins,
      surface: BoostSurfaces.room,
    );
    expect(api.lastPostPath, LifeNestApiEndpoints.livestreamBoosts);
    expect(api.lastPostBody?['surface'], 'ROOM');
    expect(api.lastPostBody?['currency'], 'COINS');
    expect(result.creatorShare, 300);
    expect(result.platformShare, 200);
  });

  test('approve stage request hits the approve endpoint', () async {
    final api = _FakeApiClient(postBody: const {});
    final repo = LiveRoomControlsRepository(api);
    await repo.approveStageRequest('room-1', 'req-9');
    expect(
      api.lastPostPath,
      LifeNestApiEndpoints.roomStageApprove('room-1', 'req-9'),
    );
  });

  test('moderation action targets the action endpoint with target user', () async {
    final api = _FakeApiClient(postBody: const {});
    final repo = LiveRoomControlsRepository(api);
    await repo.moderate('room-1', 'ban', targetUserId: 'fan-1', reason: 'spam');
    expect(
      api.lastPostPath,
      LifeNestApiEndpoints.roomModerationAction('room-1', 'ban'),
    );
    expect(api.lastPostBody?['targetUserId'], 'fan-1');
    expect(api.lastPostBody?['reason'], 'spam');
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody, this.postBody})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? getBody;
  final Object? postBody;
  String? lastGetPath;
  Map<String, Object?>? lastGetQuery;
  String? lastPostPath;
  Map<String, Object?>? lastPostBody;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastGetPath = path;
    lastGetQuery = queryParameters;
    return _ok(path, getBody);
  }

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastPostPath = path;
    lastPostBody = body as Map<String, Object?>?;
    return _ok(path, postBody);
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
