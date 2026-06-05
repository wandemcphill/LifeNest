import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/lifenest_websocket_client.dart';

void main() {
  test('deduplicator suppresses duplicate ids and idempotency keys', () {
    final deduplicator = LifeNestRealtimeDeduplicator();
    final first = _envelope(id: 'rt-1', sequence: 1, idempotencyKey: 'idem-1');
    final duplicateId = _envelope(
      id: 'rt-1',
      sequence: 2,
      idempotencyKey: 'idem-2',
    );
    final duplicateKey = _envelope(
      id: 'rt-3',
      sequence: 3,
      idempotencyKey: 'idem-1',
    );

    expect(deduplicator.remember(first), isTrue);
    expect(deduplicator.remember(duplicateId), isFalse);
    expect(deduplicator.remember(duplicateKey), isFalse);
  });

  test('recovery parses missed events and authoritative refresh targets', () {
    final recovery = LifeNestRealtimeRecovery.fromJson({
      'lastSequence': 12,
      'events': [
        _envelopeJson(
          id: 'rt-chat-1',
          sequence: 10,
          domain: 'chat',
          event: 'chat:message',
        ),
        _envelopeJson(
          id: 'rt-notification-1',
          sequence: 11,
          domain: 'notification',
          event: 'notification:created',
        ),
      ],
      'authoritativeRefresh': [
        {
          'domain': 'room',
          'path': '/rooms/room-1',
          'reason': 'reconnect_room_snapshot',
        },
        {
          'domain': 'notification',
          'path': '/notifications/users/user-1/unread-count',
          'reason': 'reconnect_unread_badge_refresh',
        },
      ],
    });

    expect(recovery.lastSequence, 12);
    expect(recovery.events.map((event) => event.event), [
      'chat:message',
      'notification:created',
    ]);
    expect(recovery.authoritativeRefresh.map((target) => target.path), [
      '/rooms/room-1',
      '/notifications/users/user-1/unread-count',
    ]);
  });

  test('recovery request carries last sequence, rooms, domains, and limit', () {
    const request = LifeNestRealtimeRecoveryRequest(
      roomIds: ['room-1'],
      domains: ['chat', 'notification'],
      limit: 50,
    );

    expect(request.toJson(9), {
      'lastSequence': 9,
      'roomIds': ['room-1'],
      'domains': ['chat', 'notification'],
      'limit': 50,
    });
  });
}

LifeNestRealtimeEnvelope _envelope({
  required String id,
  required int sequence,
  String domain = 'chat',
  String event = 'chat:message',
  String? idempotencyKey,
}) {
  return LifeNestRealtimeEnvelope.fromJson(
    _envelopeJson(
      id: id,
      sequence: sequence,
      domain: domain,
      event: event,
      idempotencyKey: idempotencyKey,
    ),
  );
}

Map<String, Object?> _envelopeJson({
  required String id,
  required int sequence,
  required String domain,
  required String event,
  String? idempotencyKey,
}) {
  return {
    'id': id,
    'sequence': sequence,
    'domain': domain,
    'event': event,
    'payload': {
      'roomId': 'room-1',
      'message': {'id': 'message-1'},
    },
    if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
  };
}
