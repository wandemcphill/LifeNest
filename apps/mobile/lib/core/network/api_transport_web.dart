import 'dart:convert';
import 'dart:html';

import 'api_wire_response.dart';

Future<ApiWireResponse> sendApiRequest({
  required String method,
  required Uri uri,
  required Map<String, String> headers,
  Object? body,
  required Duration timeout,
}) async {
  final request = HttpRequest();
  request.open(method.toUpperCase(), uri.toString());
  request.timeout = timeout.inMilliseconds;
  for (final entry in headers.entries) {
    request.setRequestHeader(entry.key, entry.value);
  }
  if (body != null) {
    request.setRequestHeader('content-type', 'application/json; charset=utf-8');
  }
  request.send(body == null ? null : jsonEncode(body));
  await request.onLoadEnd.first.timeout(timeout);
  final status = request.status ?? 0;
  if (status == 0) {
    throw StateError('The browser could not reach ${uri.origin}.');
  }
  return ApiWireResponse(statusCode: status, rawBody: request.responseText ?? '');
}
