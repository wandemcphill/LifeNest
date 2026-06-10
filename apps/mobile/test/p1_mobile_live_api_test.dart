import 'dart:async';
import 'dart:collection';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/auth/auth.dart';
import 'package:lifenest_mobile/features/payments/data/payment_repository.dart';

void main() {
  group('P1 mobile live API contracts', () {
    test(
      'ApiClient attaches bearer token and retries once after 401',
      () async {
        var token = 'expired-token';
        var refreshAttempts = 0;
        final httpClient = _QueuedHttpClient(
          responses: <_QueuedHttpResponse>[
            _QueuedHttpResponse(
              statusCode: HttpStatus.unauthorized,
              body: const <String, Object?>{'message': 'expired'},
            ),
            _QueuedHttpResponse(
              statusCode: HttpStatus.ok,
              body: const <String, Object?>{'ok': true},
            ),
          ],
        );
        final apiClient = ApiClient(
          baseUri: Uri.parse('http://localhost:3000/api'),
          httpClient: httpClient,
          accessTokenProvider: () async => token,
          sessionRefreshHandler: () async {
            refreshAttempts += 1;
            token = 'fresh-token';
            return true;
          },
        );

        final response = await apiClient.get('/wallets/account-1');

        expect(response.statusCode, HttpStatus.ok);
        expect(refreshAttempts, 1);
        expect(httpClient.requests, hasLength(2));
        expect(httpClient.requests[0].method, 'GET');
        expect(
          httpClient.requests[0].header(HttpHeaders.authorizationHeader),
          'Bearer expired-token',
        );
        expect(
          httpClient.requests[1].header(HttpHeaders.authorizationHeader),
          'Bearer fresh-token',
        );
      },
    );

    test(
      'LifeNestAuthRepository login parses common backend auth envelope',
      () async {
        final sessionStore = MemoryLifeNestAuthSessionStore();
        final apiClient = _RepositoryApiClient(
          postBody: const <String, Object?>{
            'data': <String, Object?>{
              'accessToken': 'access-1',
              'refreshToken': 'refresh-1',
              'user': <String, Object?>{
                'id': 'user-1',
                'email': 'ada@example.com',
                'displayName': 'Ada',
                'role': 'patient',
              },
              'session': <String, Object?>{
                'id': 'session-1',
                'userId': 'user-1',
                'expiresAt': '2026-06-08T00:00:00.000Z',
                'active': true,
              },
            },
          },
        );
        final repository = LifeNestAuthRepository(apiClient);
        final controller = LifeNestAuthSessionController(
          repository: repository,
          sessionStore: sessionStore,
        );

        final session = await controller.login(
          const LifeNestLoginRequest(
            email: 'ada@example.com',
            password: 'correct-horse',
          ),
        );

        expect(apiClient.lastPostPath, LifeNestApiEndpoints.authLogin);
        expect(
          apiClient.lastPostBody,
          containsPair('email', 'ada@example.com'),
        );
        expect(session.accessToken, 'access-1');
        expect(session.refreshToken, 'refresh-1');
        expect(session.user.id, 'user-1');
        expect(session.user.email, 'ada@example.com');
        expect(session.user.fullName, 'Ada');
        expect((await sessionStore.read())?.accessToken, 'access-1');
      },
    );

    test(
      'PaymentIntentResult parses provider authorization URL from envelope',
      () {
        final result = PaymentIntentResult.fromJson(const <String, Object?>{
          'paymentIntent': <String, Object?>{
            'reference': 'pay_123',
            'status': 'pending',
            'provider': 'paystack',
            'amount': 7500,
            'currency': 'NGN',
            'providerPayload': <String, Object?>{
              'authorization_url': 'https://paystack.example/checkout/pay_123',
            },
          },
        });

        expect(result.reference, 'pay_123');
        expect(result.status, 'pending');
        expect(result.provider, PaymentProviderChoice.paystack);
        expect(result.amount, 7500);
        expect(result.currency, 'NGN');
        expect(
          result.authorizationUrl,
          'https://paystack.example/checkout/pay_123',
        );
        expect(result.checkoutUrl, result.authorizationUrl);
      },
    );
  });
}

class _RepositoryApiClient extends ApiClient {
  _RepositoryApiClient({required this.postBody})
    : super(baseUri: Uri.parse('http://localhost:3000/api'));

  final Object? postBody;
  String? lastPostPath;
  Object? lastPostBody;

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
    return ApiResponse(
      uri: Uri.parse('http://localhost:3000/api$path'),
      statusCode: HttpStatus.ok,
      headers: const <String, List<String>>{},
      body: postBody,
      rawBody: jsonEncode(postBody),
    );
  }
}

class _QueuedHttpClient implements HttpClient {
  _QueuedHttpClient({required List<_QueuedHttpResponse> responses})
    : _responses = Queue<_QueuedHttpResponse>.from(responses);

  final Queue<_QueuedHttpResponse> _responses;
  final List<_CapturedRequest> requests = <_CapturedRequest>[];

  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) async {
    if (_responses.isEmpty) {
      throw StateError('No queued HTTP response for $method $url.');
    }
    final captured = _CapturedRequest(method: method, url: url);
    requests.add(captured);
    return _QueuedHttpClientRequest(captured, _responses.removeFirst());
  }

  @override
  void close({bool force = false}) {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _QueuedHttpClientRequest implements HttpClientRequest {
  _QueuedHttpClientRequest(this._captured, this._response);

  final _CapturedRequest _captured;
  final _QueuedHttpResponse _response;

  @override
  final _MutableHttpHeaders headers = _MutableHttpHeaders();

  @override
  set contentLength(int value) {}

  @override
  set persistentConnection(bool value) {}

  @override
  void write(Object? object) {
    _captured.body.write(object);
  }

  @override
  Future<HttpClientResponse> close() async {
    _captured.headers.addAll(headers.values);
    return _StreamHttpClientResponse(_response);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _StreamHttpClientResponse extends Stream<List<int>>
    implements HttpClientResponse {
  _StreamHttpClientResponse(this._response);

  final _QueuedHttpResponse _response;

  @override
  int get statusCode => _response.statusCode;

  @override
  HttpHeaders get headers => _ImmutableHttpHeaders();

  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> event)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) {
    final encoded = utf8.encode(jsonEncode(_response.body));
    return Stream<List<int>>.fromIterable(<List<int>>[encoded]).listen(
      onData,
      onError: onError,
      onDone: onDone,
      cancelOnError: cancelOnError,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _MutableHttpHeaders implements HttpHeaders {
  final Map<String, String> values = <String, String>{};

  @override
  ContentType? contentType;

  @override
  void set(String name, Object value, {bool preserveHeaderCase = false}) {
    values[name.toLowerCase()] = value.toString();
  }

  @override
  void forEach(void Function(String name, List<String> values) action) {
    for (final entry in values.entries) {
      action(entry.key, <String>[entry.value]);
    }
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _ImmutableHttpHeaders implements HttpHeaders {
  @override
  void forEach(void Function(String name, List<String> values) action) {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _QueuedHttpResponse {
  final int statusCode;
  final Object? body;

  const _QueuedHttpResponse({required this.statusCode, required this.body});
}

class _CapturedRequest {
  final String method;
  final Uri url;
  final StringBuffer body = StringBuffer();
  final Map<String, String> headers = <String, String>{};

  _CapturedRequest({required this.method, required this.url});

  String? header(String name) => headers[name.toLowerCase()];
}
