# Notification Implementation Report

## Verdict

LifeNest now has a durable in-app notification inbox implementation backed by Prisma persistence.

The implementation intentionally does not use email, SMS, OTP notification delivery, Firebase Cloud Messaging, APNS, or third-party push providers. Legacy callers may still pass older channel values, but notification creation normalizes delivery channels to `in_app` only before persistence.

## Runtime Implementation

Durable storage:

- Added Prisma model `InAppNotification`.
- Added migration `20260605120000_durable_in_app_notifications`.
- Notification rows persist notification id, user id, type, title, body, payload, metadata, channels, priority, tags, pacing metadata, state, status, timestamps, failure reason, and optional durable `dedupeKey`.

Supported notification states:

- `unread`
- `read`
- `archived`
- `deleted`

Supported repository operations:

- create
- get by id
- get by user
- unread count
- mark read
- mark all read
- archive
- soft delete
- delivery status updates for legacy compatibility

## API Endpoints

Implemented or preserved:

- `GET /notifications`
- `GET /notifications/unread-count`
- `GET /notifications/users/:userId/unread-count`
- `POST /notifications/:id/read`
- `POST /notifications/read-all`
- `POST /notifications/:id/archive`
- legacy admin-compatible delivery/failure endpoints remain available

## Product Policy Enforcement

The notification service stores only in-app notification channels.

Blocked at normalization:

- email
- SMS
- push
- Firebase/FCM-style push
- APNS-style push
- third-party push-provider delivery

Existing push worker/provider exports were removed from `NotificationsModule`.

## Domain Notification Support

The service now exposes durable creation helpers for:

- Messaging: chat message, attachment received
- Consultations: booked, accepted, declined, starting, completed
- NestReel: appreciation, comment, reply, follow, mention
- Marketplace: credential approved, credential rejected
- Wallet: top-up success, refund, payout complete
- Rooms: invite, room starting, room ended

Existing NestPulse creator notifications now use durable notification `dedupeKey` replay protection instead of a process-local notification Map.

## Multi-Device Sync

Unread count is computed from persisted `InAppNotification` rows where `state = unread`.

This means mobile device A, mobile device B, and web/admin surfaces see the same unread state after:

- restart
- redeploy
- read action
- mark-all-read action
- archived/deleted suppression

## Validation

Passed:

- `npm --workspace apps/api run typecheck`
- `DATABASE_URL=postgresql://lifenest:lifenest@localhost:5432/lifenest?schema=public npm exec --workspace apps/api -- prisma validate --schema src/database/prisma/schema.prisma`
- `node --test ".\\.tmp\\api-direct-tests\\test\\notifications.durable.spec.js" ".\\.tmp\\api-direct-tests\\test\\notifications.pacing.spec.js" ".\\.tmp\\api-direct-tests\\test\\nestpulse.creator-notifications.spec.js"`

Notification-focused direct result:

- 11 tests passed
- 0 failed

Full direct-suite status:

- `npm run check:api:direct` was run.
- Notification-focused specs passed inside the suite.
- The full suite failed on unrelated direct-test harness/runtime issues: minimal mocked `@nestjs/common` stubs missing `Global` and `Inject`, and a compiled direct-test module resolution miss for `common/auth/roles` through the realtime/auth import graph.

## Remaining Risks

- Some legacy synchronous callers still use `NotificationService.enqueue()`. It no longer stores notification state in a process-local Map, but because the legacy method must return synchronously, callers that need strict write-before-return guarantees should migrate to `enqueueDurable()`.
- Full direct-suite certification remains blocked by unrelated test harness/native dependency issues listed above.
- Realtime fanout remains optional; REST/Prisma inbox state is authoritative.
