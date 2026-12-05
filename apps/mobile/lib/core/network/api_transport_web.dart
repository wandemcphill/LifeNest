import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';

import 'package:web/web.dart' as web;

import 'api_wire_response.dart';

/// Browser transport using `window.fetch` via `package:web`.
///
/// Avoids `dart:html` so JavaScript web builds stay on supported APIs.
/// Wasm remains separately limited by `socket_io_client` until that dependency
/// gains a Wasm-safe path.
Future<ApiWireResponse> sendApiRequest({
  required String method,
  required Uri uri,
  required Map<String, String> headers,
  Object? body,
  required Duration timeout,
}) async {
  final requestHeaders = web.Headers();
  for (final entry in headers.entries) {
    requestHeaders.set(entry.key, entry.value);
  }
  if (body != null) {
    requestHeaders.set('content-type', 'application/json; charset=utf-8');
  }

  final init = web.RequestInit(
    method: method.toUpperCase(),
    headers: requestHeaders,
    body: body == null ? null : jsonEncode(body).toJS,
  );

  try {
    final response = await web.window
        .fetch(uri.toString().toJS, init)
        .toDart
        .timeout(timeout);
    final status = response.status;
    final rawBody = (await response.text().toDart).toDart;
    if (status == 0) {
      throw StateError('The browser could not reach ${uri.origin}.');
    }
    return ApiWireResponse(statusCode: status, rawBody: rawBody);
  } on TimeoutException {
    throw TimeoutException('Timed out calling ${uri.origin}', timeout);
  }
}
