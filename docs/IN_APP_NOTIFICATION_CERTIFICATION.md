# In-App Notification Certification

Date: 2026-06-05

Repository audited: `C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged`

Scope: in-app notification creation, persistence, retrieval, history, read/unread state, deletion/archive support, duplicate prevention, realtime delivery, and restart durability for API, worker, and scheduler runtimes.

Policy context: LifeNest intentionally does not rely on email verification, SMS OTP, email notifications, SMS notifications, Firebase, FCM, SendGrid, Twilio, or equivalent external messaging providers. Missing external messaging providers are not treated as blockers in this report.

## Executive Verdict

The current notification system is **not production-ready as an in-app notification system**.

The API exposes useful notification contracts and the service can create, list, mark delivered, mark read, and mark failed notifications inside a single Node process. However, the user-visible notification records are stored in a process-local `Map`, not in Prisma, Redis, or another shared durable store. This means notifications, read state, unread counts, and history are lost on API restart and are not shared across API instances or worker-created notifications.

Durability score: **34 / 100**

Production verdict: **Not certified for production in-app notifications** until notification records and state transitions are stored in a shared durable in-app inbox and delivered through a LifeNest-owned realtime path.

## Architecture Diagram

```mermaid
flowchart TD
  API["API Controllers / Domain Services"] --> NS["NotificationService"]
  OPS["Healthcare Ops Scheduler / Worker Context"] --> NSW["NotificationService in worker process"]
  NEST["NestPulse / Escrow / Visit Safety"] --> NS

  NS --> MEM["Process-local Map<string, NotificationRecord>"]
  NSW --> WMEM["Worker process-local Map"]

  NS -. optional event snapshot .-> OUTBOX["OperationalOutboxEvent table"]
  NSW -. optional event snapshot .-> OUTBOX

  CONTRACT["Redis Queue Contract: push-notifications"] --> PLACEHOLDER["Placeholder processor validates payload only"]
  PLACEHOLDER -. no inbox mutation .-> NONE["No durable notification delivery"]

  CLIENT["LifeNest client"] --> REST["/notifications REST API"]
  REST --> NS

  WS["Socket.IO gateways"] -. no notification gateway found .-> CLIENT
```

## Persistence Model

| Storage Layer | Notification Record Stored? | State Stored? | Evidence | Certification Finding |
| --- | --- | --- | --- | --- |
| Process memory | Yes | Yes | `NotificationService` keeps `private readonly notifications = new Map<string, NotificationRecord>()` | Primary storage. Not durable. Not shared across instances. |
| Prisma database | No first-class notification table found | No first-class notification state table found | No `Notification` model or notification migration found in `apps/api/src/database/prisma/schema.prisma` or migrations | Not durable for inbox retrieval or read state. |
| Operational outbox database | Partial event snapshots only | Partial event snapshots only | `OperationalOutboxEvent` stores `notification.enqueued` and `notification.status.*` payloads when the global outbox is injected | Durable trace exists, but there is no hydration path back into `NotificationService` and no notification history API over outbox. |
| Redis / BullMQ | Contract only for `push-notifications` queue | No user inbox state | Queue contract exists, but processor is a validated placeholder | Not a durable notification inbox. |
| Realtime sockets | No notification-specific socket persistence | No | Chat, room, support, and presence gateways exist; no notification gateway or notification emit path found | No realtime in-app delivery path certified. |

## API Surface

Implemented routes:

| Route | Behavior | Certification Finding |
| --- | --- | --- |
| `POST /notifications` | Creates a notification for the current user or an admin-selected user | Works in current process only. |
| `POST /notifications/livestream-reminders` | Creates a livestream reminder | Works in current process only. |
| `GET /notifications` | Lists notifications, optionally by user and status | Reads current process memory only. |
| `GET /notifications/users/:userId/unread-count` | Counts notifications whose status is not `read` | Counts current process memory only. |
| `POST /notifications/:id/delivered` | Admin/moderator marks delivered | State is current process memory only. |
| `POST /notifications/:id/read` | Owner marks read | State is current process memory only. |
| `POST /notifications/:id/failed` | Admin/moderator marks failed | State is current process memory only. |

Not implemented:

- Delete notification
- Archive notification
- Restore notification
- Durable notification history endpoint
- Notification-specific realtime stream

## Audit Findings

| Requirement | Status | Notes |
| --- | --- | --- |
| 1. Notification creation | Partially ready | `enqueue`, `sendLivestreamReminder`, and `enqueueCreatorAction` create records with type, title, body, priority, tags, pacing, and status. Creation is memory-only. |
| 2. Notification persistence | Not ready | No durable notification table. Optional outbox rows are not the inbox source of truth. |
| 3. Notification retrieval | Partially ready | `listNotifications` and `getNotification` work only inside the same process that created the record. |
| 4. Notification history | Not ready | Current list is a transient inbox. Outbox can trace events but is not exposed or hydrated as notification history. |
| 5. Read/unread state | Partially ready | `markRead` sets `readAt`, and unread count excludes `read`. State is lost on restart and not shared across API instances. |
| 6. Deletion/archive | Not ready | No delete/archive model or endpoint for notifications. |
| 7. Duplicate prevention | Weak | No durable notification-level dedupe. Some producers maintain memory dedupe, and outbox idempotency is keyed by generated notification ID plus action/status, not by semantic source event. |
| 8. Realtime delivery | Not ready | No notification websocket gateway or server emit path was found. Push worker and PushService are local stubs, not in-app realtime delivery. |
| 9. API restart durability | Not ready | API restart clears the process-local notification map. |
| 10. Worker restart durability | Partially ready for queues, not notifications | BullMQ jobs and scheduler leases can survive, but notifications created inside a worker context live in that worker process memory and are not visible to API inbox retrieval. |
| 11. Scheduler restart durability | Partially ready for scheduling, not notifications | Scheduler ownership uses Postgres distributed leases and BullMQ job IDs, but notification reminder dedupe and created notification records are memory-local. |

## Creation Behavior

`NotificationService.enqueue` validates `userId`, resolves notification type, priority, tags, quiet-hour pacing, immediate delivery status, and then writes the record to a local map.

Positive traits:

- Supports in-app channel by default.
- Supports quiet-hour deferral metadata.
- Supports safety-critical override metadata.
- Supports `delivered`, `read`, and `failed` transitions.
- Emits optional operational outbox lineage events.

Limitations:

- IDs are generated from `Date.now()` plus `Math.random()`, which is sufficient for local uniqueness but not a durable idempotency model.
- No `PrismaService` is injected into `NotificationService`.
- No database write occurs for the notification itself.

## Read, Unread, and History Behavior

Read state is represented by:

- `status = read`
- `readAt = now`

Unread state is computed as every notification for a user where `status !== read`.

This works for one process, but it is not production-safe because:

- API restart loses read/unread state.
- Multiple API instances will disagree.
- Worker-created notifications are not visible to API-created notification lists.
- There is no immutable notification transition history except optional outbox snapshots.

## Deletion and Archive Behavior

No delete or archive behavior was found for notification records.

The contracts expose mark delivered, mark read, mark failed, unread count, enqueue, and list. They do not expose archive/delete notification endpoints.

Production impact:

- Users cannot clear an in-app inbox.
- Retention policy cannot be enforced at the notification-record level.
- Historical notification records cannot be soft-deleted, archived, restored, or purged because they are not durably stored.

## Duplicate Prevention

Current duplicate controls:

- NestPulse keeps an in-memory `notificationByActionId` map for creator action notifications.
- Healthcare marketplace ops keeps an in-memory `reminderDedupeKeys` set for credential expiry reminders.
- Operational outbox writes use an idempotency key shaped like `notification:<notificationId>:<action>:<status>`.
- BullMQ queue contracts define payload-derived idempotency for `push-notifications`.

Residual duplication risks:

- All notification-service and producer dedupe maps are lost on restart.
- Different API or worker instances can create duplicate notifications for the same source event.
- The outbox idempotency key uses the generated notification ID, so it prevents duplicate outbox rows for the same in-memory notification but not duplicate notification creation for the same source event.
- Scheduler replays can create repeated reminder notifications after process restart because dedupe is memory-local.

## Realtime Behavior

No certified realtime notification delivery path was found.

Findings:

- Socket gateways exist for chat, rooms, support, and presence.
- No notification-specific Socket.IO gateway was found.
- `NotificationService.enqueue` does not emit websocket events.
- `PushService` and `PushNotificationWorker` are local stubs.
- The Redis `push-notifications` queue processor is a placeholder that validates payloads before a real provider or in-app adapter is wired.

Because LifeNest notifications are intended to live entirely inside LifeNest, the missing piece is not Firebase, FCM, SMS, or email. The missing piece is a LifeNest-owned in-app realtime channel tied to durable notification records.

## Restart Behavior

| Runtime Event | Expected Current Behavior | Certification Finding |
| --- | --- | --- |
| API process restart | Notification map resets to empty | Not durable. Existing inbox, unread count, read state, delivered state, and failed state are lost. |
| Multiple API replicas | Each process has its own notification map | Not safe for load-balanced production. User may see different inboxes depending on replica. |
| Worker process restart | BullMQ jobs can survive; worker-created notification map resets | Worker scheduler jobs may re-run, but user-visible notifications created in worker memory are lost or isolated. |
| Scheduler restart | Distributed leases and queue job IDs reduce duplicate scheduling | Notification dedupe and notification records do not survive scheduler or worker restart. |
| Redis restart | BullMQ queue durability depends on Redis persistence/topology | Notification inbox is not Redis-backed, so Redis recovery does not recover notifications. |
| Database restart | Outbox and scheduler leases survive if Postgres is durable | No notification table exists to recover inbox state. |

## Worker and Scheduler Interaction

Healthcare marketplace operations schedule jobs through Redis/BullMQ and Postgres distributed leases. Credential expiry reminders call `NotificationService.enqueue`.

Certification concern:

- In an API-only process, notifications created by REST requests are memory-local to that API process.
- In a worker/scheduler process, notifications created by jobs are memory-local to that worker application context.
- Since no shared database notification table exists, worker-created reminder notifications are not guaranteed to appear in the API user's inbox.

This is the biggest production blocker for scheduled in-app notifications.

## Channel Policy Review

The contract and service currently allow channel labels:

- `in_app`
- `push`
- `email`
- `sms`

This is not treated as an external-provider blocker. However, because LifeNest intentionally does not use email/SMS notification delivery, production code should treat email and SMS labels as inert legacy vocabulary or remove them from in-app notification inputs later.

The certification blocker is not missing email/SMS/FCM. The blocker is missing durable in-app storage and in-app realtime delivery.

## Production Readiness Score

Durability score: **34 / 100**

| Area | Score | Rationale |
| --- | --- | --- |
| Creation API | 12 / 15 | Records can be created with useful metadata and pacing. |
| Retrieval API | 7 / 15 | Lists and unread counts work only inside one process. |
| Persistence | 3 / 25 | User-visible records are memory-only. Outbox is only partial event trace. |
| Read/unread state | 5 / 10 | State transitions work but are not durable. |
| Duplicate prevention | 4 / 10 | Producer-level dedupe is memory-local; no durable semantic dedupe. |
| Realtime delivery | 0 / 10 | No notification websocket or in-app realtime event path found. |
| Worker/scheduler durability | 6 / 10 | Queue and lease infrastructure is stronger than notification storage, but notification creation remains memory-local. |
| Privacy and in-app policy alignment | 7 / 10 | No external notification dependency is required; payloads are generic in several safety flows. Channel vocabulary still includes email/SMS labels. |

## Required Production Work

These are in-app only requirements; they do not require Firebase, FCM, email, SMS, OTP, SendGrid, or Twilio.

1. Add a durable `Notification` table with user ID, type, title/body or safe summary, channels, priority, tags, status, created/scheduled/delivered/read/archived/deleted timestamps, metadata, and source idempotency key.
2. Persist all `NotificationService.enqueue` creations and status transitions in Prisma.
3. Hydrate/list notifications from the database instead of the process-local map.
4. Add durable semantic dedupe such as `(userId, sourceType, sourceId, notificationType)` or an explicit `dedupeKey`.
5. Add archive/delete support as soft-state transitions.
6. Add notification transition history or audit rows for status changes.
7. Add a LifeNest in-app realtime gateway or event stream that emits only after durable notification creation.
8. Ensure worker and scheduler jobs create notifications through the same durable service used by the API.
9. Make Redis/BullMQ delivery jobs update durable notification state, not only validate placeholder payloads.

## Verification

Full API direct suite:

```powershell
npm run check:api:direct
```

Result: **blocked before tests ran**.

Blocker:

- `apps/api/src/modules/payments/payment.service.ts(373,9): error TS1308: 'await' expressions are only allowed within async functions and at the top levels of modules.`

This compile blocker is outside the notification module and was not introduced by this documentation-only certification pass.

Notification-focused verification:

```powershell
node node_modules/typescript/bin/tsc --pretty false --target ES2022 --module CommonJS --moduleResolution Node --experimentalDecorators true --emitDecoratorMetadata true --esModuleInterop true --skipLibCheck true --types node --rootDir apps/api --outDir .tmp/notification-cert-tests apps/api/test/notifications.pacing.spec.ts apps/api/test/nestpulse.creator-notifications.spec.ts apps/api/test/healthcare-marketplace-ops.spec.ts
node --test .tmp/notification-cert-tests/test/notifications.pacing.spec.js .tmp/notification-cert-tests/test/nestpulse.creator-notifications.spec.js .tmp/notification-cert-tests/test/healthcare-marketplace-ops.spec.js
```

Result: **passed**

- Tests: 21
- Pass: 21
- Fail: 0

## Certification Conclusion

The current notification module is useful scaffolding and works for local, same-process notification flows. It is **partially durable** only in the sense that optional operational outbox rows can persist event snapshots. It is not a durable in-app inbox.

LifeNest should not certify this notification system for production until notifications are database-backed, shared across API and worker runtimes, duplicate-safe across restarts, and delivered through an internal in-app realtime mechanism.
