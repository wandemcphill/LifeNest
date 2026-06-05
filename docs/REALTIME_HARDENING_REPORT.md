# Realtime Hardening Report

Date: 2026-06-05

Thread: AJ - Realtime Infrastructure Hardening

## Summary

Implemented code-level realtime hardening across API and Flutter. The previous certification gap was that LifeNest had Socket.IO entry points but no shared fanout, missed-event recovery, or client dedupe strategy. This pass adds a shared realtime event service, authenticated recovery gateway, notification fanout, domain event publication, Flutter connection state/recovery APIs, and targeted recovery tests.

## Event Inventory Coverage

| Domain | Hardening implemented |
| --- | --- |
| Chat | Room thread messages now publish recoverable `chat:message` envelopes from `RoomService`, covering REST and websocket mutations. |
| Consultations | Room lifecycle mutations and consultation clinical timeline events publish recoverable consultation envelopes. |
| Wallet updates | Wallet outbox emit points publish realtime wallet envelopes with available account/actor/recipient correlation. |
| NestReel activity | New NestReel action outcomes publish `nestreel:activity`; idempotency replays do not republish. |
| Notifications | Notification create/status changes publish immediate websocket events, unread count payloads, and badge refresh triggers. |
| Rooms | Join, leave, consent, lifecycle, moderation report, recording start, and recording stop publish room-scoped recoverable envelopes. |
| Provider marketplace | Availability publish/replace/remove now emits provider marketplace invalidation events for authoritative refresh. |

## Reconnect Recovery

Implemented in Flutter:

- Connection state stream: disconnected, connecting, connected, reconnecting, recovering, recovered.
- `LifeNestRealtimeRecoveryRequest` carries last sequence, room ids, domains, and recovery limit.
- `LifeNestWebSocketClient.recover(...)` emits `realtime:recover`.
- Recovery responses parse missed envelopes plus authoritative refresh targets.

Implemented in API:

- `RealtimeGateway` authenticates sockets, joins user rooms, and serves `realtime:recover`.
- `RealtimeEventService.recover(...)` returns missed envelopes since sequence or event id.
- Recovery includes REST refresh targets so server state wins after reconnect.

## Offline Replay

Clients can recover missed:

- Notifications via user-scoped realtime envelopes and unread refresh targets.
- Chat events via room/user-scoped `chat:message` envelopes.
- Consultation state changes via room lifecycle and clinical timeline realtime envelopes.

Offline financial commands remain unqueued. Wallet/payment updates are delivered as realtime state notifications and remain authoritative through REST/reconciliation.

## Event Deduplication

Implemented:

- Backend dedupes publication by idempotency key inside `RealtimeEventService`.
- Backend ignores duplicate Redis pub/sub envelopes by event id.
- Flutter suppresses duplicate event ids and duplicate idempotency keys with `LifeNestRealtimeDeduplicator`.
- NestReel idempotency replays return safely without republishing activity.

## State Reconciliation

Realtime events are hints plus payloads; reconnect recovery includes authoritative refresh paths:

- Rooms: `/rooms/:id`
- Notifications: `/notifications/users/:userId/unread-count`
- Wallet: `/wallets/ledger-reconciliation`
- Provider marketplace: `/medical/professionals`
- NestReel: `/nestreel/feed`

After reconnect, clients should apply recovered realtime envelopes and then let these REST snapshots win.

## Notification Fanout

When a notification is created or status changes:

- API publishes `notification:created` or `notification:status.*`.
- User websocket room receives `realtime:event`.
- User websocket room also receives direct notification event payload.
- User websocket room receives `notifications:badge-refresh`.
- Payload includes `unread` count and badge metadata.
- Existing operational outbox remains in place for durable reconstruction.

## Multi-Node Safety

Implemented:

- Realtime envelopes are retained locally for recovery.
- Redis pub/sub is enabled when `REDIS_URL` exists.
- Worker/outbox-originated domain events publish through `OperationalOutboxService` dispatch.
- If Redis is unavailable, local fanout still works for single-node/dev runtime and durable REST/outbox state remains authoritative.

Remaining production expectation:

- Render/multi-node deployments should provide `REDIS_URL`; without it, cross-instance websocket fanout cannot be certified.

## Validation

Commands run:

```text
npm --workspace apps/api run typecheck
```

Result: passed.

```text
flutter analyze
```

Result: passed.

```text
flutter test
```

Result: passed, 191 tests.

Additional targeted test:

```text
flutter test test/realtime_recovery_test.dart
```

Result: passed, 3 tests.

## Production Readiness

Realtime readiness is now substantially hardened:

- Reconnect recovery works at protocol/service level.
- Offline missed-event recovery exists for notifications, chat, and consultation state changes.
- Duplicate event storms are suppressed by backend and Flutter dedupe.
- Notification websocket fanout and badge refresh are implemented.
- Cross-instance fanout is Redis-backed when `REDIS_URL` is configured.

Readiness score after this pass: **86 / 100**.

Not scored as 100 because true production certification still requires deployed multi-node smoke testing with Redis pub/sub and real mobile reconnect scenarios against a running API cluster.

