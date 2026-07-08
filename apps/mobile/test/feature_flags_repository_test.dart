import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/core/services/feature_flags_repository.dart';

void main() {
  test('fetchFlags parses the flag map and memoizes across calls', () async {
    final api = _FakeApiClient(
      getBody: {
        'life_network': true,
        'institution_console': false,
        'life_credits': true,
        'ai_assistant': false,
      },
    );
    final repo = FeatureFlagsRepository(api);

    final first = await repo.fetchFlags();
    final second = await repo.fetchFlags();

    expect(api.getCallCount, 1);
    expect(api.lastGetPath, LifeNestApiEndpoints.featureFlags);
    expect(first, second);
    expect(first[LifeNestFeatureFlags.lifeNetwork], isTrue);
    expect(first[LifeNestFeatureFlags.institutionConsole], isFalse);
  });

  test('isEnabled reflects a false flag', () async {
    final api = _FakeApiClient(getBody: {'ai_assistant': false});
    final repo = FeatureFlagsRepository(api);

    expect(await repo.isEnabled(LifeNestFeatureFlags.aiAssistant), isFalse);
  });

  test('isEnabled fails open (true) for an unknown flag key', () async {
    final api = _FakeApiClient(getBody: {'ai_assistant': false});
    final repo = FeatureFlagsRepository(api);

    expect(await repo.isEnabled('some_future_flag'), isTrue);
  });

  test('isEnabled fails open (true) when the request throws', () async {
    final api = _ThrowingApiClient();
    final repo = FeatureFlagsRepository(api);

    expect(await repo.isEnabled(LifeNestFeatureFlags.lifeNetwork), isTrue);
  });

  test('refresh forces a re-fetch', () async {
    final api = _FakeApiClient(getBody: {'life_network': true});
    final repo = FeatureFlagsRepository(api);

    await repo.fetchFlags();
    repo.refresh();
    await repo.fetchFlags();

    expect(api.getCallCount, 2);
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? getBody;
  int getCallCount = 0;
  String? lastGetPath;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    getCallCount += 1;
    lastGetPath = path;
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: getBody,
      rawBody: '',
    );
  }
}

class _ThrowingApiClient extends ApiClient {
  _ThrowingApiClient() : super(baseUri: Uri.parse('https://api.lifenest.test'));

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) {
    throw Exception('network error');
  }
}
