import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

typedef AccessTokenProvider = FutureOr<String?> Function();
typedef SessionRefreshHandler = FutureOr<bool> Function();

/// HTTP status codes used by the client. Defined locally so the client stays
/// free of `dart:io` (which is unavailable on Flutter web).
const int _statusOk = 200;
const int _statusMultipleChoices = 300;
const int _statusBadRequest = 400;
const int _statusUnauthorized = 401;

/// Canonical HTTP header name used to carry the bearer access token.
const String authorizationHeader = 'Authorization';

class ApiClient {
  final Uri baseUri;
  final Map<String, String> defaultHeaders;
  final Duration defaultTimeout;
  final http.Client _httpClient;
  final AccessTokenProvider? _accessTokenProvider;
  final SessionRefreshHandler? _sessionRefreshHandler;

  ApiClient({
    required this.baseUri,
    this.defaultHeaders = const {},
    this.defaultTimeout = const Duration(seconds: 20),
    http.Client? httpClient,
    AccessTokenProvider? accessTokenProvider,
    SessionRefreshHandler? sessionRefreshHandler,
  }) : _httpClient = httpClient ?? http.Client(),
       _accessTokenProvider = accessTokenProvider,
       _sessionRefreshHandler = sessionRefreshHandler;

  factory ApiClient.withBearerToken({
    required Uri baseUri,
    required String accessToken,
    Duration defaultTimeout = const Duration(seconds: 20),
    http.Client? httpClient,
  }) {
    return ApiClient(
      baseUri: baseUri,
      defaultHeaders: {authorizationHeader: 'Bearer $accessToken'},
      defaultTimeout: defaultTimeout,
      httpClient: httpClient,
    );
  }

  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) {
    return request(
      'GET',
      path,
      queryParameters: queryParameters,
      headers: headers,
      timeout: timeout,
    );
  }

  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) {
    return request(
      'POST',
      path,
      body: body,
      queryParameters: queryParameters,
      headers: headers,
      timeout: timeout,
    );
  }

  Future<ApiResponse> put(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) {
    return request(
      'PUT',
      path,
      body: body,
      queryParameters: queryParameters,
      headers: headers,
      timeout: timeout,
    );
  }

  Future<ApiResponse> patch(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) {
    return request(
      'PATCH',
      path,
      body: body,
      queryParameters: queryParameters,
      headers: headers,
      timeout: timeout,
    );
  }

  Future<ApiResponse> delete(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) {
    return request(
      'DELETE',
      path,
      body: body,
      queryParameters: queryParameters,
      headers: headers,
      timeout: timeout,
    );
  }

  Future<ApiResponse> request(
    String method,
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    var didRefresh = false;

    while (true) {
      try {
        return await _send(
          method,
          path,
          body: body,
          queryParameters: queryParameters,
          headers: headers,
          timeout: timeout,
        );
      } on ApiRequestException catch (error) {
        if (error.response.statusCode != _statusUnauthorized ||
            didRefresh ||
            _sessionRefreshHandler == null) {
          rethrow;
        }

        didRefresh = true;
        final refreshed = await Future<bool>.value(_sessionRefreshHandler());
        if (!refreshed) {
          rethrow;
        }
      }
    }
  }

  Future<ApiResponse> _send(
    String method,
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    final effectiveTimeout = timeout ?? defaultTimeout;
    final uri = _buildUri(path, queryParameters);

    final mergedHeaders = <String, String>{
      ...defaultHeaders,
      if (headers != null) ...headers,
    };
    final accessToken = await _currentAccessToken();
    if (accessToken != null && accessToken.isNotEmpty) {
      mergedHeaders[authorizationHeader] = 'Bearer $accessToken';
    }

    final httpRequest = http.Request(method.toUpperCase(), uri);
    httpRequest.headers.addAll(mergedHeaders);
    if (body != null) {
      httpRequest.headers['Content-Type'] = 'application/json';
      httpRequest.body = jsonEncode(body);
    }

    final streamed = await _httpClient.send(httpRequest).timeout(
      effectiveTimeout,
    );
    final response = await http.Response.fromStream(
      streamed,
    ).timeout(effectiveTimeout);
    final rawBody = response.body;

    final apiResponse = ApiResponse(
      uri: uri,
      statusCode: response.statusCode,
      headers: _headersToMap(response.headers),
      body: _decodeBody(rawBody),
      rawBody: rawBody,
    );

    if (response.statusCode >= _statusBadRequest) {
      throw ApiRequestException(apiResponse);
    }

    return apiResponse;
  }

  Future<String?> _currentAccessToken() async {
    final provider = _accessTokenProvider;
    if (provider == null) {
      return null;
    }
    return Future<String?>.value(provider());
  }

  void close({bool force = false}) {
    _httpClient.close();
  }

  Uri _buildUri(String path, Map<String, Object?>? queryParameters) {
    final basePath = baseUri.path.endsWith('/')
        ? baseUri.path
        : '${baseUri.path}/';
    final normalizedBase = baseUri.replace(path: basePath);
    final normalizedPath = path.startsWith('/') ? path.substring(1) : path;
    final resolved = normalizedBase.resolve(normalizedPath);

    if (queryParameters == null || queryParameters.isEmpty) {
      return resolved;
    }

    final mergedQuery = <String, String>{...resolved.queryParameters};
    for (final entry in queryParameters.entries) {
      final value = entry.value;
      if (value != null) {
        mergedQuery[entry.key] = value.toString();
      }
    }

    return resolved.replace(
      queryParameters: mergedQuery.isEmpty ? null : mergedQuery,
    );
  }

  Map<String, List<String>> _headersToMap(Map<String, String> headers) {
    final mapped = <String, List<String>>{};
    headers.forEach((name, value) {
      mapped[name] = List<String>.unmodifiable([value]);
    });
    return Map<String, List<String>>.unmodifiable(mapped);
  }

  Object? _decodeBody(String rawBody) {
    if (rawBody.isEmpty) {
      return null;
    }

    try {
      return jsonDecode(rawBody);
    } on FormatException {
      return rawBody;
    }
  }
}

class ApiResponse {
  final Uri uri;
  final int statusCode;
  final Map<String, List<String>> headers;
  final Object? body;
  final String rawBody;

  const ApiResponse({
    required this.uri,
    required this.statusCode,
    required this.headers,
    required this.body,
    required this.rawBody,
  });

  bool get isOk =>
      statusCode >= _statusOk && statusCode < _statusMultipleChoices;
}

class ApiRequestException implements Exception {
  final ApiResponse response;

  const ApiRequestException(this.response);

  @override
  String toString() {
    return 'ApiRequestException(${response.statusCode}) ${response.uri}';
  }
}
