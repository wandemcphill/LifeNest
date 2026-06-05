import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/feed/data/nestreel_repository.dart';

void main() {
  test('NestReel action attempts generate stable retry keys', () {
    var generated = 0;
    String generator({required String reelId, required String action}) {
      generated += 1;
      return 'attempt-$generated-$reelId-$action';
    }

    final first = NestReelActionAttempt.create(
      reelId: 'reel-1',
      action: 'like',
      keyGenerator: generator,
    );
    final retry = first;
    final second = NestReelActionAttempt.create(
      reelId: 'reel-1',
      action: 'like',
      keyGenerator: generator,
    );

    expect(retry.idempotencyKey, 'attempt-1-reel-1-like');
    expect(second.idempotencyKey, 'attempt-2-reel-1-like');
    expect(generated, 2);
  });

  test('NestReel repository sends idempotency key as HTTP header', () async {
    final apiClient = _FakeApiClient(body: _actionResultJson());
    final repository = NestReelRepository(apiClient);

    await repository.recordAction(
      'reel-1',
      action: 'tip',
      amount: 500,
      userId: 'user-1',
      attempt: const NestReelActionAttempt(
        idempotencyKey: 'nestreel-action-attempt-1',
      ),
    );

    expect(
      apiClient.lastPostPath,
      LifeNestApiEndpoints.nestReelActions('reel-1'),
    );
    expect(apiClient.lastPostHeaders, <String, String>{
      'Idempotency-Key': 'nestreel-action-attempt-1',
    });
    expect(apiClient.lastPostBody, <String, Object?>{
      'action': 'tip',
      'amount': 500,
      'userId': 'user-1',
    });
    expect(
      (apiClient.lastPostBody as Map<String, Object?>).containsKey(
        'idempotencyKey',
      ),
      isFalse,
    );
  });
}

Map<String, Object?> _actionResultJson() {
  return <String, Object?>{
    'reelId': 'reel-1',
    'action': 'tip',
    'accepted': true,
    'visibility': <String, Object?>{
      'score': 92,
      'poweredBy': 'nestpulse',
      'reasons': const <String>['creator trust'],
      'signals': <String, Object?>{
        'trustScore': 0.9,
        'educationalValue': 0.8,
        'saveRate': 0.2,
        'completionRate': 0.7,
        'communitySupport': 0.3,
        'tipSupport': 0.1,
        'boostCoins': 0,
        'diminishingBoost': 0,
        'misinformationRisk': 0.05,
      },
    },
    'moderation': <String, Object?>{
      'status': 'approved',
      'misinformationRisk': 0.05,
      'healthClaimReviewRequired': false,
      'amplificationAllowed': true,
      'publicLabel': 'Trust reviewed',
    },
  };
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({required this.body})
    : super(baseUri: Uri.parse('http://localhost/api'));

  final Object? body;
  String? lastPostPath;
  Object? lastPostBody;
  Map<String, String>? lastPostHeaders;

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastPostPath = path;
    lastPostBody = body;
    lastPostHeaders = headers;

    return ApiResponse(
      uri: Uri.parse('http://localhost/api$path'),
      statusCode: 200,
      headers: const <String, List<String>>{},
      body: this.body,
      rawBody: '',
    );
  }
}
