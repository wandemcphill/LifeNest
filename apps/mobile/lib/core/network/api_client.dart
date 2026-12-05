import 'dart:convert';
import 'dart:io';

import 'api_transport.dart';

typedef ApiUnauthorizedHandler = Future<bool> Function();

class ApiClient {
  final Uri baseUri;
  final Map<String, String> defaultHeaders;
  final Duration defaultTimeout;
  final HttpClient? _httpClientOverride;
  ApiUnauthorizedHandler? onUnauthorized;
  HttpClient? _lazyClient;
  bool _refreshingUnauthorized = false;

  HttpClient get _httpClient =>
      _httpClientOverride ?? (_lazyClient ??= HttpClient());

  ApiClient({
    required this.baseUri,
    Map<String, String> defaultHeaders = const {},
    this.defaultTimeout = const Duration(seconds: 20),
    this.onUnauthorized,
    HttpClient? httpClient,
  }) : defaultHeaders = Map<String, String>.from(defaultHeaders),
       _httpClientOverride = httpClient;

  factory ApiClient.withBearerToken({
    required Uri baseUri,
    required String accessToken,
    Duration defaultTimeout = const Duration(seconds: 20),
    ApiUnauthorizedHandler? onUnauthorized,
    HttpClient? httpClient,
  }) {
    return ApiClient(
      baseUri: baseUri,
      defaultHeaders: {
        'authorization': 'Bearer $accessToken',
      },
      defaultTimeout: defaultTimeout,
      onUnauthorized: onUnauthorized,
      httpClient: httpClient,
    );
  }

  void setBearerToken(String? accessToken) {
    final token = accessToken?.trim() ?? '';
    if (token.isEmpty) {
      defaultHeaders.remove('authorization');
      return;
    }
    defaultHeaders['authorization'] = 'Bearer $token';
  }

  void clearBearerToken() => setBearerToken(null);

  String? get bearerToken {
    final value = defaultHeaders['authorization'];
    if (value == null || !value.toLowerCase().startsWith('bearer ')) {
      return null;
    }
    return value.substring(7).trim();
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
    bool allowUnauthorizedRetry = true,
  }) async {
    final effectiveTimeout = timeout ?? defaultTimeout;
    final uri = _buildUri(path, queryParameters);
    final mergedHeaders = <String, String>{
      ...defaultHeaders,
      if (headers != null) ...headers,
    };
    final response = await sendApiRequest(
      method: method,
      uri: uri,
      headers: mergedHeaders,
      body: body,
      timeout: effectiveTimeout,
    );
    final apiResponse = ApiResponse(
      uri: uri,
      statusCode: response.statusCode,
      headers: const {},
      body: _decodeBody(response.rawBody),
      rawBody: response.rawBody,
    );

    if (response.statusCode == HttpStatus.unauthorized &&
        allowUnauthorizedRetry &&
        onUnauthorized != null &&
        !_refreshingUnauthorized) {
      _refreshingUnauthorized = true;
      try {
        final refreshed = await onUnauthorized!();
        if (refreshed) {
          return await request(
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
        _refreshingUnauthorized = false;
      }
    }

    if (response.statusCode >= HttpStatus.badRequest) {
      throw ApiRequestException(apiResponse);
    }

    return apiResponse;
  }

  void close({bool force = false}) {
    (_httpClientOverride ?? _lazyClient)?.close(force: force);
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

/// Reads a Nest error body when the API sent one.
///
/// The fallback stays generic when the body has no message.
String apiFailureText(
  Object error, {
  String fallback = 'The request could not be completed.',
}) {
  if (error is ApiRequestException) {
    final body = error.response.body;
    if (body is Map) {
      final message = body['message'];
      if (message is String && message.trim().isNotEmpty) {
        return message.trim();
      }
      if (message is List) {
        final text = message
            .map((item) => item.toString().trim())
            .where((item) => item.isNotEmpty)
            .join(' ');
        if (text.isNotEmpty) {
          return text;
        }
      }
    }
    if (body is String && body.trim().isNotEmpty && body.trim().length < 240) {
      return body.trim();
    }
    return '$fallback (${error.response.statusCode})';
  }
  return fallback;
}
