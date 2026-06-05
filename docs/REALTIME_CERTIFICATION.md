# Realtime Certification

Date: 2026-06-05

Thread: AG - Realtime Experience Certification

Scope: chat messaging, consultation signaling, consultation acceptance, doctor availability updates, NestReel engagement updates, wallet/payment realtime updates, notification delivery events, and room participant updates.

This certification audits implemented transports and recovery behavior only. It does not certify product workflow completeness, payment math, or deployment.

## Executive Verdict

Overall realtime production readiness score: **57 / 100 - conditional, not fully certified for production realtime claims**.

LifeNest has a Socket.IO contract surface and several backend gateway command handlers, but most product surfaces audited here rely on REST plus durable persistence, outbox events, or polling. That is safer than pretending volatile websocket delivery is authoritative, but it means realtime user experience is incomplete for multi-client state propagation.

The strongest areas are durable recovery and idempotent backend state for payments, wallet, consultation holds, and NestReel actions. The weakest areas are actual websocket fanout, mobile feature subscriptions, explicit reconnect/resubscribe behavior, and presence correctness.

## Source Inventory

Primary audited files:

- `packages/contracts/src/websocket-events.ts`
- `apps/mobile/lib/core/network/lifenest_websocket_client.dart`
- `apps/mobile/lib/core/providers/lifenest_providers.dart`
- `apps/mobile/lib/features/live/data/live_room_repository.dart`
- `apps/mobile/lib/features/feed/data/nestreel_repository.dart`
- `apps/mobile/lib/features/wallet/data/wallet_repository.dart`
- `apps/mobile/lib/features/notifications/data/notifications_repository.dart`
- `apps/mobile/lib/features/medical/data/provider_marketplace_repository.dart`
- `apps/api/src/modules/chat/gateways/chat.gateway.ts`
- `apps/api/src/modules/rooms/gateways/rooms.gateway.ts`
- `apps/api/src/modules/realtime/gateways/support.gateway.ts`
- `apps/api/src/modules/presence/gateways/presence.gateway.ts`
- `apps/api/src/modules/rooms/controllers/rooms.controller.ts`
- `apps/api/src/modules/rooms/room.service.ts`
- `apps/api/src/modules/consultations/consultations.controller.ts`
- `apps/api/src/modules/consultations/consultation.service.ts`
- `apps/api/src/modules/medical/medical.controller.ts`
- `apps/api/src/modules/payments/payment.service.ts`
- `apps/api/src/modules/wallet/wallet.service.ts`
- `apps/api/src/modules/notifications/notification.service.ts`
- `apps/api/src/modules/redis/queue-contracts.ts`

## Transport Baseline

Canonical websocket transport:

- Socket.IO path: `/socket.io/`
- Contract transport: `websocket`
- Flutter wrapper: `LifeNestWebSocketClient`
- Backend gateways: ChatGateway, RoomsGateway, SupportGateway, PresenceGateway

Important implementation facts:

- The Flutter `LifeNestWebSocketClient` exposes `connect`, `emit`, event stream forwarding, and typed helpers for a subset of room/support events.
- The wrapper uses a 20 second connect timeout, disables auto-connect, and does not implement explicit app-level reconnect backoff, resubscribe, room rejoin, or offline command queue.
- `_requireConnectedSocket()` throws when disconnected, so websocket commands are not locally queued.
- Mobile feature repositories audited for room, feed, wallet, notifications, and provider marketplace are REST-oriented. I did not find active feature-level subscriptions to the websocket client for the required product domains.
- RoomsGateway authenticates socket commands from JWT/session/device context.
- ChatGateway, SupportGateway, and PresenceGateway do not show equivalent authentication rigor in their gateway handlers.
- I did not find `@WebSocketServer`, `server.to(room).emit`, or `client.broadcast` fanout in the audited gateways. Handlers generally return command results to the caller rather than broadcasting state changes to other connected clients.

## Event Inventory

| Domain / event | Transport and path | Reconnect behavior | Duplicate handling | Offline behavior | State reconciliation | Certification |
| --- | --- | --- | --- | --- | --- | --- |
| Raw chat `send-message` | Socket.IO `/socket.io/`, event `send-message` in ChatGateway | Caller must reconnect manually or through socket.io defaults; no app resubscribe found | None found; handler echoes `{ delivered: true, message }` | Not queued | No durable room thread reconciliation in this path | **Fail for production chat** |
| Room chat `chat:message` / `room-thread-message` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/threads` | Flutter room repository uses REST; websocket wrapper can emit but no feature subscription found | No idempotency key found for thread message creation | REST call fails; no websocket offline queue | `GET /rooms/:id` returns room thread state | **Partial** |
| `room:join` / `join-room` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/join` | No automatic rejoin after disconnect found | Presence updates are server-side; no idempotency key on join | Must refetch/rejoin explicitly | `GET /rooms/:id` returns participants and lifecycle | **Partial** |
| `room:leave` / `leave-room` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/leave` | No automatic leave reconciliation after disconnect found | Repeated leaves update leftAt; no explicit duplicate key | Not queued | Room snapshot refetch | **Partial** |
| Consultation acceptance by room entry | REST/Socket.IO room join; patient join can move scheduled to waiting, provider join can move waiting to active | No client resubscribe found; recovery by room snapshot | Lifecycle transition is server-authoritative; join itself has no expectedVersion | Must retry/refetch | Room response includes lifecycle and version | **Partial** |
| `room:lifecycle-transition` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/lifecycle` | Recovery by snapshot | Requires `expectedVersion`; accepts `idempotencyKey` | Not queued | Versioned room response and lifecycle events | **Pass for mutation safety, partial for realtime delivery** |
| `room:consent` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/consents` | Recovery by snapshot/consent state | No explicit client idempotency observed in mobile | Not queued | Room/consent response via REST | **Partial** |
| `room:report` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/reports` | Recovery by REST report list | No explicit duplicate key in gateway path | Not queued | `GET /rooms/:id/reports` for authorized roles | **Partial** |
| `stage:raise-hand` / `raise-hand` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/raise-hand` | Recovery by room/request state | Service can model request state; no mobile idempotency found | Not queued | REST room/request state | **Partial** |
| `stage:audio-request` / `request-audio` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/audio-requests` | Recovery by room/request state | No mobile idempotency found | Not queued | REST request state | **Partial** |
| `stage:request` / `request-stage` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/stage-requests` | Recovery by room/request state | No mobile idempotency found | Not queued | REST request state | **Partial** |
| `stage:request-review` / `review-stage-request` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/stage-requests/:requestId/review` | Recovery by room/request state | Review state is server-side; duplicate behavior depends on service state | Not queued | REST request state | **Partial** |
| `stage:request-cancel` / `request-cancel` | Socket.IO `/socket.io/` and REST cancel endpoints | Recovery by request state | Cancellation state can suppress repeats if already terminal | Not queued | REST request state | **Partial** |
| `stage:request-expire` / `request-expire` | Socket.IO `/socket.io/` and REST expire endpoints | Recovery by request state | Expiry state can suppress repeats if already terminal | Not queued | REST request state | **Partial** |
| `reaction:burst` / `reaction-burst` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/reactions/burst` | No resubscribe/fanout guarantee found | No duplicate key found; reactions are volatile by nature | Not queued | Weak; no durable requirement confirmed | **Partial to fail** |
| `recording:start` / `recording-start` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/recordings/start` | Recovery by room recording state | Server rejects if active recording already exists | Not queued | Room recording state and replay linkage | **Partial** |
| `recording:stop` / `recording-stop` | Socket.IO `/socket.io/` and REST `POST /rooms/:id/recordings/stop` | Recovery by room recording/replay state | Server requires active recording | Not queued | Replay record and room recording state | **Partial** |
| `room-events` | Socket.IO `/socket.io/` catalog endpoint | No persistent subscription behavior | Not applicable | Not applicable | Returns event catalog only | **Pass as catalog only** |
| Support `support-group-join` | Socket.IO `/socket.io/`, SupportGateway | No explicit resubscribe found | No duplicate key found | Not queued | Service state may be refetched outside gateway; not verified as realtime | **Partial** |
| Support `anonymous-message` / `support:anonymous-message` | Socket.IO `/socket.io/`, SupportGateway; Flutter wrapper emits `support:anonymous-message` while gateway subscribes to `anonymous-message` | Event name mismatch risk between wrapper and gateway | No duplicate key found | Not queued | Support service state, if refetched | **Fail until event names are reconciled** |
| Support `support-thread-message` | Socket.IO `/socket.io/`, SupportGateway | No resubscribe found | No duplicate key found | Not queued | Support service state | **Partial** |
| `support-events` | Socket.IO `/socket.io/` catalog endpoint | Not applicable | Not applicable | Not applicable | Returns support event catalog only | **Pass as catalog only** |
| Presence `room-presence` | Socket.IO `/socket.io/`, PresenceGateway | No reconnect strategy found | Not applicable | Not queued | Handler returns `{ participants: 0, roomId }` | **Fail for real participant presence** |
| Healthcare room contract events `healthcare-room:snapshot`, `healthcare-room:lifecycle-changed`, `healthcare-room:participant-updated`, `healthcare-room:consent-recorded`, `healthcare-room:moderation-reported` | Defined in contracts; no matching gateway producers found in audit | No subscriber behavior found | Depends on underlying REST state | Not queued | Room REST snapshot exists but not event-driven | **Contract-only, not certified** |
| Replay events `replay:ready`, `replay.job.queued`, `replay.job.processing`, `replay.job.failed`, `replay.archived` | Defined in contracts; REST replay endpoints exist | No realtime subscriber found | Replay service has durable records/jobs, but websocket delivery not found | No websocket offline queue | REST replay list/get/process/archive | **Partial for REST recovery, not realtime** |
| Doctor availability publish/replace/remove | REST `GET/POST /medical/professionals/:id/availability`, `/replace`, `/:windowId/remove`, and slots endpoint | Mobile must refetch; no websocket path found | Slot hold flow has idempotency support; availability publish/replace does not expose realtime duplicate suppression in mobile audit | REST failure only; no offline queue | Refetch availability and slots | **Partial, REST-only** |
| Consultation holds and booking availability | REST `/consultations/availability`, `/holds`, `/availability/check`, booking/status endpoints | Refetch holds/consultation state | Service has `idempotencyKey` support for holds and consultation operations | No offline queue for booking or financial actions | Consultation get/list/timeline endpoints | **Pass for durable mutation safety, not realtime** |
| NestReel engagement actions | REST `POST /nestreel/reels/:id/actions` with `Idempotency-Key`; no websocket path found | Refetch feed/edges | Stable per-attempt idempotency key in Flutter repository | Feed has cached/low-bandwidth fallback; financial/unsafe actions are not queued as websocket events | `fetchFeedWithFallback`, `fetchEdges`, action response | **Pass for retry safety, fail for realtime update delivery** |
| Wallet balance, ledger, payouts, settlements | REST wallet endpoints plus durable wallet outbox events | Refetch wallet/ledger/payout state | Wallet service uses business keys and outbox idempotency | No client realtime queue; financial operations should remain online-only | Wallet ledger integrity/reconciliation endpoints | **Partial; durable but not realtime to client** |
| Payment intent, webhook, status, reconciliation | REST/payment provider webhooks plus durable outbox | Refetch transaction/webhook receipt/reconciliation reports | Webhook inbox and outbox idempotency are present | No client realtime path found | Payment transaction, webhook receipts, reconciliation reports | **Partial; durable but not client realtime** |
| Notification enqueued/status delivered/read/failed | REST notification endpoints, Redis push queue, notification outbox | Refetch list/unread count | Notification outbox key includes notification id, action, and status | No websocket or push subscription verified in Flutter audit | `listNotifications`, `unreadCount`, delivered/read/failed endpoints | **Partial, polling/outbox only** |

## Reconnect Strategy

Implemented:

- Flutter websocket wrapper prevents duplicate pending `connect()` attempts with `_connectCompleter`.
- A disconnected socket is cleared so a later `connect()` can create a new socket.
- Socket events are forwarded through a broadcast stream for consumers that subscribe.
- REST repositories can refetch authoritative state after reconnect or app resume.
- NestReel feed has cache and low-bandwidth fallback behavior.

Missing or not verified:

- No explicit exponential backoff policy in the Flutter realtime wrapper.
- No app-level resubscribe list for rooms, support groups, presence, or healthcare room snapshots.
- No automatic rejoin of rooms after disconnect.
- No last-event-id, sequence number, or gap-fill query in the websocket client.
- No websocket offline queue. This is appropriate for financial/safety-sensitive actions, but the app should surface refetch/retry paths for safe realtime-only commands.
- No feature-level use of `LifeNestWebSocketClient.messages` found for required domains, so server events are not visibly reconciling screens.

Recommended reconnect model before production realtime claims:

1. Treat REST snapshots as source of truth after any reconnect.
2. Reconnect the websocket with authenticated session context.
3. Rejoin active room/support subscriptions from an in-memory active subscription registry.
4. Immediately refetch current room, consultation, notification, wallet, and feed state.
5. Drop unsafe/financial commands created offline; require a fresh online user action.
6. Apply websocket events only if they are newer than local snapshot version or idempotently merge by durable id.

## Stale-State Risks

- **No verified websocket fanout**: Gateway handlers return command responses, but I did not find room-scoped broadcast/fanout. Other clients may not see updates until they poll or refetch.
- **Presence is stubbed**: `room-presence` returns zero participants and is not derived from healthcare room participant records.
- **Mobile is REST-first**: The core feature repositories for live rooms, wallet, notifications, provider availability, and NestReel do not appear to subscribe to websocket events.
- **Contract drift exists**: Contract events include `healthcare-room:*` and `support:anonymous-message`, while audited gateways use other event names or do not produce those contract events.
- **Duplicate chat risk**: Room thread messages do not show client idempotency keys, so retry after timeout can create duplicate messages.
- **Notification delivery is not realtime to Flutter**: Backend has push queue/outbox semantics, but the audited mobile repository is REST polling/state mutation only.
- **Wallet/payment updates are durable but not live**: Outbox events support reconstruction, but there is no audited client websocket bridge.
- **Doctor availability updates are REST-only**: Users may see stale provider slots until manual/scheduled refetch.
- **API build currently fails typecheck**: See validation section. This blocks production readiness independent of websocket design.

## Offline Recovery Behavior

Certified recovery paths:

- NestReel feed can return cached or low-bandwidth fallback responses.
- Room state can be refetched through REST after reconnect.
- Consultation holds, booking, timeline, notes, attachments, and status can be refetched through REST.
- Wallet ledger, payout state, payment transactions, webhook receipts, and reconciliation reports can be reconstructed through durable REST/read models.
- Notifications can be listed and unread count can be recomputed through REST.

Not certified:

- Offline websocket command queue.
- Offline financial queueing. This should remain intentionally absent.
- Automatic replay of room chat/reaction/stage commands after reconnect.
- Automatic stale slot invalidation push to waiting provider discovery screens.
- Automatic delivery of payment/wallet/notification outbox events to Flutter screens.

## State Reconciliation

Recommended authoritative reconciliation endpoints by domain:

- Chat and room participant state: `GET /rooms/:id`
- Room reports: `GET /rooms/:id/reports`
- Replays: room replay endpoints and replay service endpoints
- Consultation state: `GET /consultations/:id`, `GET /consultations`, timeline endpoints
- Doctor availability: `GET /medical/professionals/:id/availability`, `GET /medical/professionals/:id/availability/slots`
- NestReel: `GET /nestreel/feed`, `GET /nestreel/reels/:id/edges`
- Wallet: wallet, ledger, payouts, ledger integrity, ledger reconciliation endpoints
- Payments: transaction, webhook receipts, webhook receipt summary, reconciliation reports
- Notifications: list notifications, unread count, delivered/read/failed mutation results

For production, websocket updates should be treated as hints that trigger refetch/merge, not as the only source of truth.

## Domain Scores

| Domain | Score | Grade | Reason |
| --- | ---: | --- | --- |
| Chat messaging | 55 | Partial | Durable room thread REST path exists, but raw chat gateway is echo-only and no broadcast/subscription path is certified. |
| Consultation signaling | 60 | Partial | REST and Socket.IO command handlers exist for stage/audio/recording flows, but no fanout/resubscribe certification. |
| Consultation acceptance | 65 | Partial | Room entry drives lifecycle safely, and lifecycle transitions use version checks, but clients must refetch after turbulence. |
| Doctor availability updates | 45 | Weak | Availability is REST-only; no realtime invalidation or mobile subscription found. |
| NestReel engagement updates | 62 | Partial | Idempotent action requests and feed cache are good; no realtime engagement update path found. |
| Wallet/payment realtime updates | 58 | Partial | Durable outbox/reconciliation exists; no client realtime delivery path, and API typecheck currently fails. |
| Notification delivery events | 52 | Partial | Backend queue/outbox and REST state exist; no Flutter websocket/push delivery subscription verified. |
| Room participant updates | 48 | Weak | Room join/leave update state, but PresenceGateway is stubbed and fanout is not certified. |

## Production Readiness Assessment

LifeNest is **not yet production certified for realtime experience claims**.

It is closer to production ready for **durable eventual consistency** than for live synchronized multi-client behavior. In practical terms, the system can often recover by refetching REST state, but users on two devices or two roles in the same consultation cannot rely on audited websocket fanout to stay synchronized without polling or manual refresh.

Minimum readiness gates before certification:

- Fix API typecheck failure.
- Add or certify gateway fanout for room/chat/participant lifecycle events.
- Align contract event names with gateway events and Flutter helper methods.
- Implement client reconnect and resubscribe behavior for active rooms/support sessions.
- Make presence derive from actual participant state, not a stub count.
- Bridge payment, wallet, and notification outbox events to a client-visible delivery surface, or explicitly document those domains as polling-only.
- Add duplicate suppression/idempotency for retryable room chat and stage commands where duplicate user intent is harmful.

## Validation

Commands run:

```text
flutter analyze
```

Result:

```text
Analyzing mobile...
No issues found! (ran in 408.6s)
```

```text
npm --workspace apps/api run typecheck
```

Result:

```text
src/modules/payments/payment.service.ts(373,9): error TS1308: 'await' expressions are only allowed within async functions and at the top levels of modules.
npm error Lifecycle script `typecheck` failed with error:
npm error code 2
```

The typecheck blocker is in `apps/api/src/modules/payments/payment.service.ts` and was not modified by this certification thread.

## Final Certification

No deployment was performed.

Certification status: **Conditional fail for production realtime**, **partial pass for durable recovery through REST/outbox**.

