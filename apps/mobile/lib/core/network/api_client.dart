import 'dart:async';
import 'dart:convert';
import 'dart:io';

typedef AccessTokenProvider = FutureOr<String?> Function();
typedef SessionRefreshHandler = FutureOr<bool> Function();

class ApiClient {
  final Uri baseUri;
  final Map<String, String> defaultHeaders;
  final Duration defaultTimeout;
  final HttpClient _httpClient;
  final AccessTokenProvider? _accessTokenProvider;
  final SessionRefreshHandler? _sessionRefreshHandler;

  ApiClient({
    required this.baseUri,
    this.defaultHeaders = const {},
    this.defaultTimeout = const Duration(seconds: 20),
    HttpClient? httpClient,
    AccessTokenProvider? accessTokenProvider,
    SessionRefreshHandler? sessionRefreshHandler,
  }) : _httpClient = httpClient ?? HttpClient(),
       _accessTokenProvider = accessTokenProvider,
       _sessionRefreshHandler = sessionRefreshHandler;

  factory ApiClient.withBearerToken({
    required Uri baseUri,
    required String accessToken,
    Duration defaultTimeout = const Duration(seconds: 20),
    HttpClient? httpClient,
  }) {
    return ApiClient(
      baseUri: baseUri,
      defaultHeaders: {HttpHeaders.authorizationHeader: 'Bearer $accessToken'},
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
        if (error.response.statusCode != HttpStatus.unauthorized ||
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
    final request = await _httpClient
        .openUrl(method.toUpperCase(), uri)
        .timeout(effectiveTimeout);

    final mergedHeaders = <String, String>{
      ...defaultHeaders,
      if (headers != null) ...headers,
    };
    final accessToken = await _currentAccessToken();
    if (accessToken != null && accessToken.isNotEmpty) {
      mergedHeaders[HttpHeaders.authorizationHeader] = 'Bearer $accessToken';
    }

    for (final entry in mergedHeaders.entries) {
      request.headers.set(entry.key, entry.value);
    }

    if (body != null) {
      request.headers.contentType = ContentType.json;
      request.write(jsonEncode(body));
    }

    final response = await request.close().timeout(effectiveTimeout);
    final rawBody = await utf8.decodeStream(response).timeout(effectiveTimeout);
    final apiResponse = ApiResponse(
      uri: uri,
      statusCode: response.statusCode,
      headers: _headersToMap(response.headers),
      body: _decodeBody(rawBody),
      rawBody: rawBody,
    );

    if (response.statusCode >= HttpStatus.badRequest) {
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
    _httpClient.close(force: force);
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

  Map<String, List<String>> _headersToMap(HttpHeaders headers) {
    final mapped = <String, List<String>>{};
    headers.forEach((name, values) {
      mapped[name] = List<String>.unmodifiable(values);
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
      statusCode >= HttpStatus.ok && statusCode < HttpStatus.multipleChoices;
}

class ApiRequestException implements Exception {
  final ApiResponse response;

  const ApiRequestException(this.response);

  @override
  String toString() {
    return 'ApiRequestException(${response.statusCode}) ${response.uri}';
  }
}
