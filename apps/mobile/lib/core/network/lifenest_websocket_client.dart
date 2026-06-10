import 'dart:async';
import 'dart:convert';

import 'package:socket_io_client/socket_io_client.dart' as io;

import 'api_json.dart';
import 'lifenest_api_contracts.dart';

enum LifeNestRealtimeConnectionState {
  disconnected,
  connecting,
  connected,
  reconnecting,
  recovering,
  recovered,
}

class LifeNestWebSocketClient {
  static const socketIoPath = '/socket.io/';
  static const socketIoTransports = <String>['websocket'];

  final Uri uri;
  final String socketPath;
  final List<String> transports;
  final Duration connectTimeout;
  final Future<String?> Function()? accessTokenProvider;

  io.Socket? _socket;
  Completer<void>? _connectCompleter;
  var _connectionState = LifeNestRealtimeConnectionState.disconnected;
  int _lastSequence = 0;
  String? _lastAccessToken;
  final LifeNestRealtimeDeduplicator _deduplicator =
      LifeNestRealtimeDeduplicator();
  final StreamController<LifeNestRealtimeMessage> _messages =
      StreamController<LifeNestRealtimeMessage>.broadcast();
  final StreamController<LifeNestRealtimeConnectionState> _connectionStates =
      StreamController<LifeNestRealtimeConnectionState>.broadcast();

  LifeNestWebSocketClient({
    required this.uri,
    String? socketPath,
    this.transports = socketIoTransports,
    this.connectTimeout = const Duration(seconds: 20),
    this.accessTokenProvider,
  }) : socketPath = _normalizeSocketPath(socketPath ?? _pathFromUri(uri));

  Stream<LifeNestRealtimeMessage> get messages => _messages.stream;

  Stream<LifeNestRealtimeConnectionState> get connectionStates =>
      _connectionStates.stream;

  bool get isConnected => _socket?.connected ?? false;

  LifeNestRealtimeConnectionState get connectionState => _connectionState;

  int get lastSequence => _lastSequence;

  Future<void> connect({
    Iterable<String>? protocols,
    Map<String, Object?>? hello,
    LifeNestRealtimeRecoveryRequest? recovery,
  }) async {
    final accessToken = await _resolveAccessToken();
    final currentSocket = _socket;
    if (
      currentSocket != null &&
          currentSocket.connected &&
          accessToken == _lastAccessToken
    ) {
      return;
    }

    final pendingConnect = _connectCompleter;
    if (pendingConnect != null) {
      return pendingConnect.future;
    }

    currentSocket?.dispose();
    _setConnectionState(
      currentSocket == null
          ? LifeNestRealtimeConnectionState.connecting
          : LifeNestRealtimeConnectionState.reconnecting,
    );

    final completer = Completer<void>();
    final socket = io.io(
      _socketOrigin.toString(),
      _socketOptions(protocols, accessToken: accessToken),
    );

    _socket = socket;
    _connectCompleter = completer;

    socket.onConnect((_) {
      if (!completer.isCompleted) {
        completer.complete();
      }
      if (hello != null) {
        sendJson(hello);
      }
      if (recovery != null) {
        recover(recovery);
      }
      _lastAccessToken = accessToken;
      _setConnectionState(LifeNestRealtimeConnectionState.connected);
    });
    socket.onConnectError((error) {
      _messages.addError(error);
      _setConnectionState(LifeNestRealtimeConnectionState.disconnected);
      if (!completer.isCompleted) {
        completer.completeError(_asError(error));
      }
    });
    socket.onError((error) {
      _messages.addError(error);
      _setConnectionState(LifeNestRealtimeConnectionState.disconnected);
      if (!completer.isCompleted) {
        completer.completeError(_asError(error));
      }
    });
    socket.onDisconnect((_) {
      if (identical(_socket, socket)) {
        _socket = null;
      }
      _setConnectionState(LifeNestRealtimeConnectionState.disconnected);
    });
    socket.onAny((event, data) => _handleSocketEvent(event, data));

    socket.connect();

    try {
      await completer.future.timeout(connectTimeout);
    } on Object {
      if (identical(_socket, socket)) {
        _socket = null;
      }
      socket.dispose();
      rethrow;
    } finally {
      if (identical(_connectCompleter, completer)) {
        _connectCompleter = null;
      }
    }
  }

  void sendJson(Map<String, Object?> message) {
    final eventValue = message['event'] ?? message['type'];
    if (eventValue is String && eventValue.isNotEmpty) {
      final payloadValue = message['payload'];
      final payload = payloadValue is Map
          ? ApiJson.map(payloadValue)
          : <String, Object?>{
              for (final entry in message.entries)
                if (entry.key != 'event' && entry.key != 'type')
                  entry.key: entry.value,
            };
      emit(eventValue, payload: payload);
      return;
    }

    _requireConnectedSocket().emit('message', message);
  }

  void emit(
    String event, {
    Map<String, Object?> payload = const <String, Object?>{},
  }) {
    _requireConnectedSocket().emit(event, payload);
  }

  void subscribeRealtime({
    Iterable<String> roomIds = const <String>[],
    Iterable<String> domains = const <String>[],
  }) {
    emit(
      'realtime:subscribe',
      payload: {
        'roomIds': roomIds.toList(growable: false),
        'domains': domains.toList(growable: false),
      },
    );
  }

  void recover(LifeNestRealtimeRecoveryRequest request) {
    emit('realtime:recover', payload: request.toJson(_lastSequence));
    _setConnectionState(LifeNestRealtimeConnectionState.recovering);
  }

  void acknowledgeRealtime({int? sequence}) {
    emit('realtime:ack', payload: {'sequence': sequence ?? _lastSequence});
  }

  Stream<LifeNestRealtimeMessage> onEvent(String event) {
    return messages.where((message) => message.event == event);
  }

  void joinRoom(
    String roomId, {
    String? userId,
    String? displayName,
    String? alias,
  }) {
    emit(
      LifeNestWebSocketEvents.roomJoin,
      payload: {
        'roomId': roomId,
        if (userId != null) 'userId': userId,
        if (displayName != null) 'displayName': displayName,
        if (alias != null) 'alias': alias,
      },
    );
  }

  void leaveRoom(String roomId, {String? userId}) {
    emit(
      LifeNestWebSocketEvents.roomLeave,
      payload: {'roomId': roomId, if (userId != null) 'userId': userId},
    );
  }

  void sendRoomMessage(
    String roomId, {
    required String body,
    String? userId,
    String? alias,
  }) {
    emit(
      LifeNestWebSocketEvents.chatMessage,
      payload: {
        'roomId': roomId,
        'body': body,
        if (userId != null) 'userId': userId,
        if (alias != null) 'alias': alias,
      },
    );
  }

  void sendAnonymousSupportMessage(
    String groupId, {
    required String body,
    String? userId,
    String? alias,
  }) {
    emit(
      LifeNestWebSocketEvents.anonymousMessage,
      payload: {
        'groupId': groupId,
        'body': body,
        if (userId != null) 'userId': userId,
        if (alias != null) 'alias': alias,
      },
    );
  }

  void raiseHand(String roomId, {required String userId, String? alias}) {
    emit(
      LifeNestWebSocketEvents.raiseHand,
      payload: {
        'roomId': roomId,
        'userId': userId,
        if (alias != null) 'alias': alias,
      },
    );
  }

  void requestAudio(String roomId, {required String userId, String? alias}) {
    emit(
      LifeNestWebSocketEvents.audioRequest,
      payload: {
        'roomId': roomId,
        'userId': userId,
        if (alias != null) 'alias': alias,
      },
    );
  }

  void sendReactionBurst(
    String roomId, {
    required String reaction,
    String? userId,
  }) {
    emit(
      LifeNestWebSocketEvents.reactionBurst,
      payload: {
        'roomId': roomId,
        'reaction': reaction,
        if (userId != null) 'userId': userId,
      },
    );
  }

  void sendText(String message) {
    _requireConnectedSocket().emit('message', message);
  }

  Future<void> close({int code = 1000, String? reason}) async {
    final socket = _socket;
    _socket = null;
    _connectCompleter = null;
    _lastAccessToken = null;
    _setConnectionState(LifeNestRealtimeConnectionState.disconnected);
    socket?.offAny();
    socket?.disconnect();
    socket?.dispose();
  }

  Future<void> dispose() async {
    await close();
    await _messages.close();
    await _connectionStates.close();
  }

  io.Socket _requireConnectedSocket() {
    final socket = _socket;
    if (socket == null || !socket.connected) {
      throw StateError('LifeNest Socket.IO client is not connected.');
    }
    return socket;
  }

  Future<String?> _resolveAccessToken() async {
    final provider = accessTokenProvider;
    if (provider == null) {
      return null;
    }

    final token = (await provider())?.trim();
    return token == null || token.isEmpty ? null : token;
  }

  Map<String, dynamic> _socketOptions(
    Iterable<String>? protocols, {
    String? accessToken,
  }) {
    var builder = io.OptionBuilder()
        .setTransports(transports)
        .setPath(socketPath)
        .setTimeout(connectTimeout.inMilliseconds)
        .disableAutoConnect();

    if (accessToken != null) {
      builder = builder.setAuth(<String, Object?>{
        'token': 'Bearer $accessToken',
      });
    }

    if (protocols != null && protocols.isNotEmpty) {
      builder = builder.setProtocols(protocols.toList(growable: false));
    }

    if (uri.queryParameters.isNotEmpty) {
      builder = builder.setQuery(uri.queryParameters);
    }

    return builder.build();
  }

  Uri get _socketOrigin {
    final scheme = switch (uri.scheme) {
      'ws' => 'http',
      'wss' => 'https',
      '' => 'http',
      _ => uri.scheme,
    };

    return Uri(
      scheme: scheme,
      host: uri.host,
      port: uri.hasPort ? uri.port : null,
    );
  }

  void _handleSocketEvent(dynamic event, dynamic data) {
    final eventName = event.toString();
    if (eventName == 'realtime:event') {
      final envelope = LifeNestRealtimeEnvelope.fromRaw(data);
      if (envelope != null) {
        _addEnvelope(envelope);
        return;
      }
    }

    if (eventName == 'realtime:recovery') {
      final recovery = LifeNestRealtimeRecovery.fromRaw(data);
      if (recovery != null) {
        for (final envelope in recovery.events) {
          _addEnvelope(envelope);
        }
        _setConnectionState(LifeNestRealtimeConnectionState.recovered);
      }
    }

    _messages.add(LifeNestRealtimeMessage.fromSocketEvent(eventName, data));
  }

  void _addEnvelope(LifeNestRealtimeEnvelope envelope) {
    if (!_deduplicator.remember(envelope)) {
      return;
    }

    if (envelope.sequence > _lastSequence) {
      _lastSequence = envelope.sequence;
    }
    _messages.add(LifeNestRealtimeMessage.fromRealtimeEnvelope(envelope));
  }

  void _setConnectionState(LifeNestRealtimeConnectionState state) {
    if (_connectionState == state) {
      return;
    }

    _connectionState = state;
    if (!_connectionStates.isClosed) {
      _connectionStates.add(state);
    }
  }

  static Object _asError(Object? error) {
    return error ?? StateError('LifeNest Socket.IO connection failed.');
  }

  static String _pathFromUri(Uri uri) {
    if (uri.path.isEmpty || uri.path == '/') {
      return socketIoPath;
    }
    return uri.path;
  }

  static String _normalizeSocketPath(String path) {
    final trimmed = path.trim();
    if (trimmed.isEmpty || trimmed == '/') {
      return socketIoPath;
    }

    final leading = trimmed.startsWith('/') ? trimmed : '/$trimmed';
    return leading.endsWith('/') ? leading : '$leading/';
  }
}

class LifeNestRealtimeMessage {
  final Object? raw;
  final Object? body;
  final Map<String, Object?>? json;
  final String? event;

  const LifeNestRealtimeMessage({
    required this.raw,
    required this.body,
    required this.json,
    required this.event,
  });

  Map<String, Object?> get payload {
    final envelopePayload = ApiJson.map(json?['payload']);
    if (envelopePayload.isNotEmpty) {
      return envelopePayload;
    }

    final currentJson = json;
    if (currentJson == null) {
      return const <String, Object?>{};
    }

    return Map<String, Object?>.unmodifiable({
      for (final entry in currentJson.entries)
        if (entry.key != 'event' && entry.key != 'type') entry.key: entry.value,
    });
  }

  bool get isContractEvent {
    final currentEvent = event;
    return currentEvent != null &&
        LifeNestWebSocketEvents.all.contains(currentEvent);
  }

  factory LifeNestRealtimeMessage.fromRaw(Object? raw) {
    final body = _decodeRaw(raw);
    final json = _asJsonMap(body);
    final eventValue = json?['event'] ?? json?['type'];

    return LifeNestRealtimeMessage(
      raw: raw,
      body: body,
      json: json,
      event: eventValue is String ? eventValue : null,
    );
  }

  factory LifeNestRealtimeMessage.fromSocketEvent(String event, Object? data) {
    final body = _decodeRaw(data);
    final json = _asJsonMap(body);
    final eventValue = json?['event'] ?? json?['type'] ?? event;

    return LifeNestRealtimeMessage(
      raw: {'event': event, 'data': body},
      body: body,
      json:
          json ??
          Map<String, Object?>.unmodifiable({'event': event, 'payload': body}),
      event: eventValue is String ? eventValue : event,
    );
  }

  factory LifeNestRealtimeMessage.fromRealtimeEnvelope(
    LifeNestRealtimeEnvelope envelope,
  ) {
    return LifeNestRealtimeMessage(
      raw: envelope.raw,
      body: envelope.payload,
      json: Map<String, Object?>.unmodifiable({
        'event': envelope.event,
        'payload': envelope.payload,
        'realtime': envelope.toJson(),
      }),
      event: envelope.event,
    );
  }

  static Object? _decodeRaw(Object? raw) {
    if (raw is List<int>) {
      return utf8.decode(raw);
    }

    if (raw is String) {
      try {
        return jsonDecode(raw);
      } on FormatException {
        return raw;
      }
    }

    return raw;
  }

  static Map<String, Object?>? _asJsonMap(Object? body) {
    if (body is! Map) {
      return null;
    }

    final mapped = <String, Object?>{};
    for (final entry in body.entries) {
      mapped[entry.key.toString()] = entry.value;
    }
    return Map<String, Object?>.unmodifiable(mapped);
  }
}

class LifeNestRealtimeRecoveryRequest {
  const LifeNestRealtimeRecoveryRequest({
    this.roomIds = const <String>[],
    this.domains = const <String>[],
    this.limit = 100,
  });

  final Iterable<String> roomIds;
  final Iterable<String> domains;
  final int limit;

  Map<String, Object?> toJson(int lastSequence) {
    return {
      'lastSequence': lastSequence,
      'roomIds': roomIds.toList(growable: false),
      'domains': domains.toList(growable: false),
      'limit': limit,
    };
  }
}

class LifeNestRealtimeRecovery {
  const LifeNestRealtimeRecovery({
    required this.events,
    required this.lastSequence,
    required this.authoritativeRefresh,
  });

  final List<LifeNestRealtimeEnvelope> events;
  final int lastSequence;
  final List<LifeNestRealtimeRefreshTarget> authoritativeRefresh;

  factory LifeNestRealtimeRecovery.fromJson(Map<String, Object?> json) {
    final data = ApiJson.map(json['data']);
    final source = data.isNotEmpty ? data : json;
    return LifeNestRealtimeRecovery(
      events: ApiJson.mapList(
        source['events'],
      ).map(LifeNestRealtimeEnvelope.fromJson).toList(growable: false),
      lastSequence: ApiJson.intValue(source['lastSequence']),
      authoritativeRefresh: ApiJson.mapList(
        source['authoritativeRefresh'],
      ).map(LifeNestRealtimeRefreshTarget.fromJson).toList(growable: false),
    );
  }

  static LifeNestRealtimeRecovery? fromRaw(Object? raw) {
    final message = LifeNestRealtimeMessage.fromRaw(raw);
    final json = message.json;
    if (json == null) {
      return null;
    }

    return LifeNestRealtimeRecovery.fromJson(json);
  }
}

class LifeNestRealtimeEnvelope {
  const LifeNestRealtimeEnvelope({
    required this.id,
    required this.sequence,
    required this.domain,
    required this.event,
    required this.payload,
    required this.raw,
    this.idempotencyKey,
  });

  final String id;
  final int sequence;
  final String domain;
  final String event;
  final Map<String, Object?> payload;
  final Map<String, Object?> raw;
  final String? idempotencyKey;

  factory LifeNestRealtimeEnvelope.fromJson(Map<String, Object?> json) {
    return LifeNestRealtimeEnvelope(
      id: ApiJson.stringValue(json['id']),
      sequence: ApiJson.intValue(json['sequence']),
      domain: ApiJson.stringValue(json['domain']),
      event: ApiJson.stringValue(json['event']),
      payload: ApiJson.map(json['payload']),
      raw: json,
      idempotencyKey: ApiJson.optionalString(json['idempotencyKey']),
    );
  }

  static LifeNestRealtimeEnvelope? fromRaw(Object? raw) {
    final message = LifeNestRealtimeMessage.fromRaw(raw);
    final json = message.json;
    if (json == null) {
      return null;
    }

    return LifeNestRealtimeEnvelope.fromJson(json);
  }

  Map<String, Object?> toJson() {
    return Map<String, Object?>.unmodifiable({
      'id': id,
      'sequence': sequence,
      'domain': domain,
      'event': event,
      'payload': payload,
      if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
    });
  }
}

class LifeNestRealtimeDeduplicator {
  LifeNestRealtimeDeduplicator({this.limit = 512});

  final int limit;
  final Set<String> _seenEventIds = <String>{};
  final Set<String> _seenIdempotencyKeys = <String>{};

  bool remember(LifeNestRealtimeEnvelope envelope) {
    if (envelope.id.isNotEmpty && _seenEventIds.contains(envelope.id)) {
      return false;
    }

    final idempotencyKey = envelope.idempotencyKey;
    if (idempotencyKey != null &&
        idempotencyKey.isNotEmpty &&
        _seenIdempotencyKeys.contains(idempotencyKey)) {
      return false;
    }

    if (envelope.id.isNotEmpty) {
      _seenEventIds.add(envelope.id);
    }
    if (idempotencyKey != null && idempotencyKey.isNotEmpty) {
      _seenIdempotencyKeys.add(idempotencyKey);
    }
    _trim(_seenEventIds);
    _trim(_seenIdempotencyKeys);
    return true;
  }

  void _trim(Set<String> values) {
    while (values.length > limit) {
      values.remove(values.first);
    }
  }
}

class LifeNestRealtimeRefreshTarget {
  const LifeNestRealtimeRefreshTarget({
    required this.domain,
    required this.path,
    required this.reason,
  });

  final String domain;
  final String path;
  final String reason;

  factory LifeNestRealtimeRefreshTarget.fromJson(Map<String, Object?> json) {
    return LifeNestRealtimeRefreshTarget(
      domain: ApiJson.stringValue(json['domain']),
      path: ApiJson.stringValue(json['path']),
      reason: ApiJson.stringValue(json['reason']),
    );
  }
}
