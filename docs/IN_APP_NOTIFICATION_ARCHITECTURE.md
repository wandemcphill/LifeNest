# In-App Notification Architecture

Date: 2026-06-05  
Thread: AB - Notification Architecture Finalization

## Product Decision

LifeNest has chosen a pure in-app notification model:

- No signup email verification.
- No OTP verification.
- No SMS.
- No FCM.
- No APNS/APNs.
- No third-party push provider.
- No email delivery provider.

Notifications must exist only inside authenticated LifeNest app sessions, realtime websocket sessions, and the in-app notification center.

## Current Assumption Audit

| Assumption | Current Evidence | AB Decision |
| --- | --- | --- |
| Authentication uses password/session only | `AuthService.register`, `login`, `refresh`, JWT session validation, refresh-token/device-session records, PIN and custom recovery-question flows exist. | Keep password/session as the launch authentication model. |
| Signup email verification is not required | Registration stores an email and creates the user/session without a required email-verification step. No hard `emailVerified` launch gate was found. | Keep email as an account identifier, not a verified notification channel. |
| OTP is not part of launch auth | Legacy `OtpChallenge`, `auth/otp/request`, `auth/otp/verify`, mobile route constants, and contract routes still exist. | Treat as a conflict with this product decision. These surfaces must be disabled, removed, or marked non-launch before production. |
| SMS is not used | `SmsService.sendOtp()` is a local-success stub. No real SMS provider was found. | Do not wire SMS. Remove or quarantine OTP/SMS stubs from launch paths. |
| External push is not used | `PushService` and `PushNotificationWorker` return local success; BullMQ push processor is placeholder; no Firebase/FCM/APNs/Expo provider was found. | Do not wire push. Delete or quarantine push-worker semantics from the notification architecture. |
| Email delivery is not used | `EmailService.sendWelcomeEmail()` returns local success; no SMTP/SES/SendGrid/Mailgun/Postmark/Resend provider was found. | Do not wire email. Email is not a notification channel. |
| Current notification store is durable | `NotificationService` stores notifications in a process-local `Map`. No Prisma notification model was found. | Not acceptable. Replace with a durable notification store before launch. |
| Current mobile notification center exists | Mobile has notification list/unread/read repository calls, a notification center screen, and an app-shell unread badge refresh. | Useful client scaffolding, but it must be backed by durable API state and realtime sync. |

## Implications

1. A user who is not currently running the app cannot be alerted by LifeNest. Without APNS/FCM, the OS will not wake the app, show lock-screen banners, update system notification trays, or reliably update app badges while the app is closed.
2. Background delivery means "available on next app foreground/resume/sync," not "pushed to device while closed."
3. Foreground attention can use in-app sound, vibration, visible badge updates, unread counts, banners/toasts, room-level UI prompts, and the notification center.
4. Email and phone fields must not be presented as verified communication channels or proof of identity.
5. OTP routes and SMS/email/push stubs create product-contract confusion and should be removed from launch contracts or hard-disabled.
6. All notification state must be persisted before realtime fanout. Websocket delivery is a convenience layer, not the source of truth.
7. Notification payloads must be privacy-safe. Websocket and notification-center summaries should not expose clinical notes, raw attachment contents, moderation scores, reporter identity, provider private documents, payment secrets, or audit internals.

## Required Architecture

### Core Principles

- **In-app only:** the only valid channel is `in_app`.
- **Durable first:** write notification rows in the database before any websocket emit.
- **Idempotent:** every source event must carry a stable event key and every recipient notification must have a stable dedupe key.
- **Multi-pod safe:** notification creation, unread counts, read state, and realtime fanout must work across multiple API pods and workers.
- **Realtime best effort:** websocket delivery is at-least-once while connected; clients recover missed notifications by cursor sync.
- **Foreground attention only:** sound, vibration, banners, and app badges are app-runtime behavior, not external push behavior.

### Durable Notification Store

Replace the process-local `NotificationService.notifications` map with Prisma-backed models. Recommended model shape:

| Model | Purpose | Required Fields |
| --- | --- | --- |
| `NotificationEvent` | Durable source event ledger. | `id`, `eventKey` unique, `source`, `sourceId`, `aggregateType`, `aggregateId`, `actorId`, `occurredAt`, `payload`, `createdAt`. |
| `InAppNotification` | Per-recipient notification row. | `id`, `userId`, `eventId`, `type`, `category`, `title`, `body`, `priority`, `attentionLevel`, `actionRoute`, `metadata`, `dedupeKey` unique, `coalesceKey`, `createdAt`, `availableAt`, `deliveredAt`, `readAt`, `dismissedAt`, `archivedAt`, `expiresAt`. |
| `NotificationDeliveryReceipt` | Per-device websocket delivery/ack state. | `id`, `notificationId`, `userId`, `deviceSessionId`, `connectionId`, `status`, `sentAt`, `ackedAt`, `lastError`, `createdAt`, `updatedAt`. |
| `NotificationPreference` | In-app attention preferences only. | `userId`, category toggles, sound/vibration preference, quiet-hours metadata, urgent override policy. |
| `NotificationUnreadCounter` | Optional projection for fast badges. | `userId`, `unreadCount`, `lastNotificationAt`, `version`, `updatedAt`. |

Indexes and constraints:

- `InAppNotification(userId, createdAt)`.
- `InAppNotification(userId, readAt, createdAt)`.
- `InAppNotification(userId, category, createdAt)`.
- Unique `NotificationEvent.eventKey`.
- Unique `InAppNotification.dedupeKey`.
- Unique delivery receipt on `(notificationId, deviceSessionId, connectionId)` where practical.

No `channel` field should accept `push`, `email`, or `sms` in the launch model. If a channel field remains for backward compatibility, it must be constrained to `in_app` only.

### Event Creation Flow

1. Domain service completes its business mutation.
2. Domain service writes or enqueues a `NotificationEvent` with a stable `eventKey`.
3. Notification mapper expands the event into one or more `InAppNotification` rows inside the same transaction when possible, or through the operational outbox with idempotent dedupe keys.
4. Unread counter projection updates in the same transaction as notification row creation.
5. After commit, the realtime fanout layer publishes `notification:new` and `notification:badge` to active websocket connections for the target user.
6. Client acknowledges receipt. Missing acknowledgements do not delete or fail the notification.
7. On reconnect/resume, clients call list/sync with a cursor and reconcile the notification center and unread count.

## Event To Notification Matrix

All rows are `in_app` only.

| Event | Recipient | Type | Priority | Foreground Attention | Action Route | Dedupe / Coalescing |
| --- | --- | --- | --- | --- | --- | --- |
| Messaging: new chat message | Conversation participants except sender | `message.new` | Normal | Soft chime, badge, unread count | Chat thread | `message:{messageId}:user:{userId}`; coalesce by conversation while unread. |
| Messaging: consultation message | Patient/provider participant except sender | `consultation.message` | High during active consultation, normal otherwise | Chime/vibration when consultation active | Consultation room/thread | `consultation_message:{messageId}:user:{userId}`. |
| Messaging: attachment received | Authorized recipient | `attachment.received` | High for clinical, normal for general chat | Chime, badge; no file details in toast | Attachment detail or consultation | `attachment:{attachmentId}:user:{userId}`. |
| Consultation booked | Patient and provider | `consultation.booked` | Normal | Badge, center item | Consultation detail | `consultation:{id}:booked:user:{userId}`. |
| Consultation accepted | Patient | `consultation.accepted` | High | Chime, badge | Consultation detail | `consultation:{id}:accepted:user:{patientId}`. |
| Consultation declined | Patient | `consultation.declined` | High | Chime, badge; calm copy | Consultation detail / reschedule | `consultation:{id}:declined:user:{patientId}`. |
| Consultation starting | Patient and provider | `consultation.starting` | Urgent | Loud sound, vibration, banner, badge | Waiting room / room lobby | `consultation:{id}:starting:user:{userId}`; allow reminder cadence. |
| Consultation ended | Patient and provider | `consultation.ended` | Normal | Soft chime, badge | Session summary | `consultation:{id}:ended:user:{userId}`. |
| NestReel appreciation received | Creator/recipient | `nestreel.appreciation_received` | High | Chime, badge | Reel/appreciation receipt | `appreciation:{id}:recipient:{userId}`. |
| NestReel comment | Reel owner or mentioned participant | `nestreel.comment` | Normal | Soft chime, badge | Reel comments | `comment:{commentId}:user:{userId}`. |
| NestReel reply | Parent commenter / mentioned user | `nestreel.reply` | Normal | Soft chime, badge | Comment thread | `reply:{replyId}:user:{userId}`. |
| NestReel mention | Mentioned user | `nestreel.mention` | High | Chime, badge | Mention target | `mention:{sourceId}:user:{mentionedUserId}`. |
| NestReel follow | Followed user | `nestreel.follow` | Normal | Badge, optional soft chime | Follower profile | `follow:{followerId}:{followedId}`. |
| Room invite | Invited participant | `room.invite` | High | Chime/vibration if foreground | Room lobby | `room:{roomId}:invite:user:{userId}`. |
| Room starting | Room participants | `room.starting` | Urgent for healthcare room, high otherwise | Loud sound/vibration for urgent | Room lobby/waiting room | `room:{roomId}:starting:user:{userId}`; reminder cadence allowed. |
| Room ended | Room participants | `room.ended` | Normal | Soft chime, badge | Room summary | `room:{roomId}:ended:user:{userId}`. |
| Marketplace credential approved | Provider/account owner | `marketplace.credential_approved` | High | Chime, badge | Provider verification status | `credential:{credentialId}:approved:user:{userId}`. |
| Marketplace credential rejected | Provider/account owner | `marketplace.credential_rejected` | High | Chime, badge; neutral copy | Provider verification status | `credential:{credentialId}:rejected:user:{userId}`. |
| Wallet top-up success | Wallet owner | `wallet.topup_success` | Normal | Soft chime, badge | Wallet ledger | `payment:{paymentReference}:topup:user:{userId}`. |
| Wallet refund | Wallet owner | `wallet.refund` | High | Chime, badge | Wallet ledger / transaction | `payment:{paymentReference}:refund:user:{userId}`. |
| Wallet payout completed | Payout owner | `wallet.payout_completed` | High | Chime, badge | Payout detail | `payout:{payoutId}:completed:user:{userId}`. |

## Realtime Model

Use the existing websocket infrastructure, not external push:

- Add a dedicated authenticated notification websocket surface, for example `NotificationGateway`.
- Authenticate sockets with the same JWT/session/device-session validation pattern used by healthcare room websockets.
- On connect, join the socket to `user:{userId}` and `device:{deviceSessionId}` rooms.
- Emit only privacy-safe event summaries:
  - `notification:new`
  - `notification:badge`
  - `notification:read`
  - `notification:dismissed`
  - `notification:sync_required`
- Client emits:
  - `notification:ack`
  - `notification:read`
  - `notification:mark_all_read`
  - `notification:sync_since`
- For multiple API pods, use a shared Redis/Socket.IO adapter or an internal fanout worker so a notification created on one pod reaches sockets connected to another pod.
- LiveKit presence can help decide whether a user is actively in a room and whether to show a room-local prompt. LiveKit must not become a notification provider and must not be used to alert users outside the active app/session.

Realtime event payloads should include:

- `notificationId`
- `type`
- `category`
- `priority`
- `attentionLevel`
- `title`
- `body`
- `actionRoute`
- `createdAt`
- `unreadCount`
- `cursor`

Payloads should not include raw clinical notes, attachment bodies, moderation internals, audit IDs, reporter identity, payment secrets, or provider private documents.

## Foreground Attention Model

When the app is foregrounded and connected:

- Normal updates: notification center row, app-shell badge, unread count.
- High updates: in-app banner, sound if enabled, vibration if enabled.
- Urgent updates: loud sound, vibration, banner, badge, and persistent in-app prompt until acknowledged.
- Quiet hours: defer normal updates visually; allow urgent/safety updates only when product policy says they are safety-critical.
- Consultation/room starting: loud foreground attention is allowed because the user can act immediately.

The mobile app should store user preferences for:

- Sound on/off.
- Vibration on/off.
- Category-level muting.
- Quiet hours.
- Urgent override consent.

## Background Limitations Without Push

Without APNS/FCM/third-party push:

- The server cannot wake a closed app.
- The server cannot show OS lock-screen notifications.
- The server cannot reliably update the OS app badge while the app is closed.
- Websocket delivery stops when the OS suspends the app or the network connection is closed.
- Background users receive updates when they reopen the app, resume the app, or reconnect websocket.
- The app should call notification sync on boot, auth refresh, foreground resume, network reconnect, and after room/consultation route entry.

This limitation must be visible in launch planning. If LifeNest needs off-app emergency alerts later, that is a separate product decision and must not be smuggled into this in-app-only architecture.

## Delivery Guarantees

| Guarantee | Target |
| --- | --- |
| Notification creation | At-least-once source event processing with exactly-once recipient row creation by dedupe key. |
| Realtime delivery | At-least-once while the user has an active authenticated websocket connection. |
| Missed delivery recovery | Cursor-based REST/websocket sync returns missed rows from durable storage. |
| Multi-device delivery | Every active device receives realtime fanout; each device may ack independently. |
| Read state | User-level read state is authoritative and syncs to all devices. |
| Ordering | Sort by `createdAt`, then stable `id`; cursor prevents gaps on reconnect. |
| Duplicates | Clients must dedupe by `notificationId`; backend must dedupe by `dedupeKey`. |
| Background delivery | No active delivery guarantee while app is closed or suspended. Recovery occurs on next sync. |

## Read And Unread Model

- A notification is unread when `readAt` is null and `dismissedAt` is null.
- `deliveredAt` means an active app session received the row or sync response; it does not mean the user read it.
- `readAt` is per user, not per device, so reading on one device clears unread state on all devices.
- Delivery receipts are per device and informational.
- `markRead(notificationId)` updates `readAt`, decrements the unread projection, and broadcasts `notification:read`.
- `markAllRead(category?)` batch-updates rows and broadcasts `notification:badge`.
- Unread count should come from the database/projection, not a process-local counter.
- The notification center should support cursor pagination, filtering by category/status, and stale-count reconciliation.

## Multi-Device Sync Model

1. Device connects websocket and authenticates.
2. Server sends `notification:badge` with current unread count and cursor.
3. Device requests `sync_since(cursor)` or REST `GET /notifications?cursor=...`.
4. Server returns ordered notifications plus latest cursor and unread count.
5. Device displays local notification center rows and updates app-shell badge.
6. If the user reads/dismisses a row on one device, the backend updates durable state and broadcasts the state change to every active device.
7. If a device misses a broadcast, the next cursor sync fixes the local state.

## Required API Surface

Minimum launch API:

- `GET /notifications?cursor=&limit=&category=&status=`
- `GET /notifications/unread-count`
- `POST /notifications/:id/read`
- `POST /notifications/read-all`
- `POST /notifications/:id/dismiss`
- `GET /notifications/preferences`
- `PUT /notifications/preferences`

Internal-only API:

- `POST /internal/notifications/events`
- `POST /internal/notifications/fanout/retry`
- `GET /ops/notifications/health`
- `GET /ops/notifications/backlog`

The public `POST /notifications` enqueue route should not remain user-writable in production. Notification creation should come from domain events and trusted internal/admin operations only.

## Launch Recommendation

**FAIL**

The pure in-app product direction is coherent and safer than pretending unsupported push/SMS/email channels exist. The current implementation is not launch-ready because:

1. Notification rows are process-local and lost on restart.
2. Notification state does not survive multiple API pods.
3. Realtime notification fanout is not implemented as a durable websocket-backed delivery path.
4. Existing notification channel types still include `push`, `email`, and `sms`.
5. Push, email, and SMS local-success stubs remain in the codebase.
6. Legacy OTP routes, contract constants, and `OtpChallenge` persistence remain, conflicting with the no-OTP product decision.
7. Background-app limitations are not yet encoded into user-facing expectations and launch operations.

Launch can move to **WARNING** only after the durable in-app store, authenticated notification websocket fanout, read/unread sync, and forbidden channel cleanup are implemented and tested.

Launch can move to **PASS** only after foreground attention, multi-device sync, restart recovery, multi-pod delivery, and cursor-based missed-notification recovery pass staging tests.

## Verification

| Command | Result |
| --- | --- |
| `flutter analyze` from `apps/mobile` | Passed. No issues found. Reported runtime: 550.8s. |
| `flutter test` from `apps/mobile` | Passed. 188 tests passed. |
