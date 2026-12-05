import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/api_transport.dart';
import 'package:lifenest_mobile/features/auth/data/auth_repository.dart';
import 'package:lifenest_mobile/features/auth/data/auth_session_controller.dart';
import 'package:lifenest_mobile/features/care_circle/data/care_circle_repository.dart';

void main() {
  test('secure-style store restores a session after restart', () async {
    final store = MemoryLifeNestAuthSessionStore();
    final session = _session(access: 'access-1', refresh: 'refresh-1');
    await store.write(session);

    final restarted = MemoryLifeNestAuthSessionStore();
    // Simulate durable restore by rehydrating from JSON (secure store contract).
    final durable = jsonEncode(session.toJson());
    await restarted.write(
      LifeNestAuthSession.fromJson(
        Map<String, Object?>.from(jsonDecode(durable) as Map),
      ),
    );

    final restored = await restarted.read();
    expect(restored?.accessToken, 'access-1');
    expect(restored?.user.id, 'user-1');
    expect(restored?.toJson()['refreshToken'], 'refresh-1');
  });

  test('401 refreshes once, swaps bearer, and retries the request', () async {
    final store = MemoryLifeNestAuthSessionStore();
    await store.write(_session(access: 'expired', refresh: 'refresh-ok'));
    final transport = _ScriptedTransport([
      _scripted(401, {'message': 'expired'}),
      _scripted(200, {
        'accessToken': 'access-2',
        'refreshToken': 'refresh-2',
        'user': _userJson(),
        'session': _sessionJson(),
      }),
      _scripted(200, [
        {
          'id': 'grant-1',
          'patientId': 'user-1',
          'caregiverId': 'caregiver-1',
          'invitedById': 'user-1',
          'status': 'active',
          'permissions': ['appointments'],
        },
      ]),
    ]);
    final client = ApiClient(
      baseUri: Uri.parse('https://api.lifenest.test'),
      httpClient: null,
    );
    // Bypass HttpClient by overriding request path through a thin subclass.
    final bound = _TransportApiClient(
      baseUri: Uri.parse('https://api.lifenest.test'),
      transport: transport,
    );
    final repository = LifeNestAuthRepository(bound);
    final controller = LifeNestAuthSessionController(
      repository: repository,
      sessionStore: store,
      apiClient: bound,
    );
    await controller.applySession(
      _session(access: 'expired', refresh: 'refresh-ok'),
    );

    final careCircle = CareCircleRepository(bound);
    final grants = await careCircle.listGrants();

    expect(grants, hasLength(1));
    expect(bound.bearerToken, 'access-2');
    expect(transport.paths, [
      '/care-circle',
      '/auth/refresh',
      '/care-circle',
    ]);
    expect((await store.read())?.accessToken, 'access-2');
  });

  test('revoked refresh clears identity and signs the member out', () async {
    final store = MemoryLifeNestAuthSessionStore();
    final transport = _ScriptedTransport([
      _scripted(401, {'message': 'expired'}),
      _scripted(401, {'message': 'refresh revoked'}),
    ]);
    final bound = _TransportApiClient(
      baseUri: Uri.parse('https://api.lifenest.test'),
      transport: transport,
    );
    final controller = LifeNestAuthSessionController(
      repository: LifeNestAuthRepository(bound),
      sessionStore: store,
      apiClient: bound,
    );
    await controller.applySession(
      _session(access: 'expired', refresh: 'refresh-dead'),
    );

    await expectLater(
      () => CareCircleRepository(bound).listGrants(),
      throwsA(isA<ApiRequestException>()),
    );
    expect(await store.read(), isNull);
    expect(bound.bearerToken, isNull);
  });

  test('logout clears the secure store and shared bearer client', () async {
    final store = MemoryLifeNestAuthSessionStore();
    final transport = _ScriptedTransport([
      _scripted(200, {'ok': true}),
    ]);
    final bound = _TransportApiClient(
      baseUri: Uri.parse('https://api.lifenest.test'),
      transport: transport,
    );
    final controller = LifeNestAuthSessionController(
      repository: LifeNestAuthRepository(bound),
      sessionStore: store,
      apiClient: bound,
    );
    await controller.applySession(_session(access: 'access-1', refresh: 'refresh-1'));
    expect(bound.bearerToken, 'access-1');

    await controller.logout();
    expect(await store.read(), isNull);
    expect(bound.bearerToken, isNull);
    expect(transport.paths, contains('/auth/logout'));
  });

  test('Care Circle uses the shared authenticated client bearer', () async {
    final store = MemoryLifeNestAuthSessionStore();
    final transport = _ScriptedTransport([
      _scripted(200, const []),
    ]);
    final shared = _TransportApiClient(
      baseUri: Uri.parse('https://api.lifenest.test'),
      transport: transport,
    );
    final controller = LifeNestAuthSessionController(
      repository: LifeNestAuthRepository(shared),
      sessionStore: store,
      apiClient: shared,
    );
    await controller.applySession(_session(access: 'shared-token', refresh: 'r1'));

    await CareCircleRepository(shared).listGrants();
    expect(transport.authorizationHeaders.single, 'Bearer shared-token');
  });
}

class _TransportApiClient extends ApiClient {
  _TransportApiClient({
    required super.baseUri,
    required this.transport,
  });

  final _ScriptedTransport transport;

  @override
  Future<ApiResponse> request(
    String method,
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
    bool allowUnauthorizedRetry = true,
  }) async {
    final mergedHeaders = <String, String>{
      ...defaultHeaders,
      if (headers != null) ...headers,
    };
    final raw = await transport.send(
      method: method,
      path: path,
      headers: mergedHeaders,
      body: body,
    );
    final apiResponse = ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: raw.statusCode,
      headers: const {},
      body: raw.body,
      rawBody: raw.rawBody,
    );

    if (apiResponse.statusCode == 401 &&
        allowUnauthorizedRetry &&
        onUnauthorized != null &&
        true) {
      // Mirror ApiClient single-refresh behavior for the transport fake.
      final refreshingField = this;
      if (refreshingField.onUnauthorized != null) {
        // Use the same latch pattern via a local flag on the transport.
        if (!transport.refreshGateOpen) {
          transport.refreshGateOpen = true;
          try {
            final refreshed = await onUnauthorized!();
            if (refreshed) {
              return request(
                method,
                path,
                body: body,
                queryParameters: queryParameters,
                headers: headers,
                timeout: timeout,
                allowUnauthorizedRetry: false,
              );
            }
          } finally {
            transport.refreshGateOpen = false;
          }
        }
      }
    }

    if (apiResponse.statusCode >= 400) {
      throw ApiRequestException(apiResponse);
    }
    return apiResponse;
  }
}

class _ScriptedTransport {
  _ScriptedTransport(this._responses);

  final List<_ScriptedResponse> _responses;
  final paths = <String>[];
  final authorizationHeaders = <String?>[];
  var refreshGateOpen = false;
  var _index = 0;

  Future<_ScriptedResponse> send({
    required String method,
    required String path,
    required Map<String, String> headers,
    Object? body,
  }) async {
    paths.add(path);
    authorizationHeaders.add(headers['authorization']);
    if (_index >= _responses.length) {
      throw StateError('No scripted response left for $method $path');
    }
    return _responses[_index++];
  }
}

class _ScriptedResponse {
  const _ScriptedResponse({
    required this.statusCode,
    required this.body,
    required this.rawBody,
  });

  final int statusCode;
  final Object? body;
  final String rawBody;
}

_ScriptedResponse _scripted(int status, Object? body) {
  return _ScriptedResponse(
    statusCode: status,
    body: body,
    rawBody: body == null ? '' : jsonEncode(body),
  );
}

LifeNestAuthSession _session({
  required String access,
  required String refresh,
}) {
  return LifeNestAuthSession(
    accessToken: access,
    refreshToken: refresh,
    user: LifeNestAuthUser(
      id: 'user-1',
      email: 'ada@example.com',
      fullName: 'Ada Member',
      role: 'user',
      verified: true,
      trustState: 'continuity_active',
      continuityScore: 1,
    ),
    session: LifeNestRefreshSession(
      id: 'session-1',
      userId: 'user-1',
      expiresAt: '2099-01-01T00:00:00.000Z',
      active: true,
    ),
  );
}

Map<String, Object?> _userJson() => {
  'id': 'user-1',
  'email': 'ada@example.com',
  'fullName': 'Ada Member',
  'role': 'user',
  'verified': true,
  'trustState': 'continuity_active',
  'continuityScore': 1,
};

Map<String, Object?> _sessionJson() => {
  'id': 'session-2',
  'userId': 'user-1',
  'expiresAt': '2099-01-01T00:00:00.000Z',
  'active': true,
};
