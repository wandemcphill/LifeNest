import 'dart:collection';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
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

class _QueuedHttpClient extends http.BaseClient {
  _QueuedHttpClient({required List<_QueuedHttpResponse> responses})
    : _responses = Queue<_QueuedHttpResponse>.from(responses);

  final Queue<_QueuedHttpResponse> _responses;
  final List<_CapturedRequest> requests = <_CapturedRequest>[];

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    if (_responses.isEmpty) {
      throw StateError(
        'No queued HTTP response for ${request.method} ${request.url}.',
      );
    }
    final captured = _CapturedRequest(
      method: request.method,
      url: request.url,
    );
    for (final entry in request.headers.entries) {
      captured.headers[entry.key.toLowerCase()] = entry.value;
    }
    requests.add(captured);

    final response = _responses.removeFirst();
    final bodyBytes = utf8.encode(jsonEncode(response.body));
    return http.StreamedResponse(
      Stream<List<int>>.value(bodyBytes),
      response.statusCode,
    );
  }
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
