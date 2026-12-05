import 'dart:convert';
import 'dart:io';

import 'api_wire_response.dart';

Future<ApiWireResponse> sendApiRequest({
  required String method,
  required Uri uri,
  required Map<String, String> headers,
  Object? body,
  required Duration timeout,
}) async {
  final client = HttpClient();
  try {
    final request = await client
        .openUrl(method.toUpperCase(), uri)
        .timeout(timeout);
    for (final entry in headers.entries) {
      request.headers.set(entry.key, entry.value);
    }
    if (body != null) {
      request.headers.contentType = ContentType.json;
      request.write(jsonEncode(body));
    }
    final response = await request.close().timeout(timeout);
    final rawBody = await utf8.decodeStream(response).timeout(timeout);
    return ApiWireResponse(statusCode: response.statusCode, rawBody: rawBody);
  } finally {
    client.close(force: true);
  }
}
