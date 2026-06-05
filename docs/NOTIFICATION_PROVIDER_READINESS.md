# Notification Provider Readiness

Thread: X - Notification Implementation Audit  
Audit date: 2026-06-04  
Scope: push notifications, Firebase/FCM references, email, SMS, queue processing, provider credentials, duplicate risks, and production blockers.

## Executive Verdict

LifeNest notification readiness is **not production-ready for external delivery**.

What exists today:

- In-app notification API contracts and mobile inbox client support.
- Process-local notification records with pacing, quiet-hours, priority, safety-critical, read, delivered, and failed states.
- Operational outbox lineage for notification events when Prisma/outbox is available.
- Reserved BullMQ `push-notifications` queue contract, retry policy, DLQ naming, and worker runtime scaffolding.

What does not exist today:

- No real push provider.
- No Firebase/FCM integration.
- No APNs or Expo push integration.
- No real email provider.
- No real SMS provider.
- No durable notification table.
- No queue producer from `NotificationService` to `push-notifications`.
- No worker execution path that calls a provider and records real delivery receipts.

## Capability Matrix

| Capability | Current Status | Real Provider? | Durable? | Worker-backed? | Evidence | Production Readiness |
| --- | --- | --- | --- | --- | --- | --- |
| In-app notification creation | Partial | No external provider needed | No, process-local `Map` only | No | `apps/api/src/modules/notifications/notification.service.ts` stores `NotificationRecord` in memory | Not restart-safe |
| Notification listing/unread/read | Partial | No external provider needed | No | No | `NotificationsController` exposes list, unread, delivered, read, failed endpoints | Not durable |
| Notification pacing/quiet hours | Partial | No | No | No | `NotificationService.resolvePacing()` and `apps/api/test/notifications.pacing.spec.ts` | Logic exists, but state is process-local |
| Push notifications | Stub | No | No | Placeholder only | `PushService.sendPushNotification()` and `PushNotificationWorker.sendNotification()` return local success | Blocked |
| Firebase/FCM | Missing | No | No | No | No `firebase-admin`, `firebase_messaging`, Firebase env vars, or FCM HTTP calls found | Blocked |
| APNs/Expo push | Missing | No | No | No | No APNs/Expo SDKs, env vars, or adapter code found | Blocked |
| Email | Stub | No | No | No | `EmailService.sendWelcomeEmail()` returns `{ sent: true }` | Blocked if email is required |
| SMS | Stub | No | No | No | `SmsService.sendOtp()` returns `{ delivered: true }` | Blocked if SMS/OTP/safety escalation is required |
| Push queue contract | Partial | No | Queue jobs can be durable in Redis | Placeholder | `push-notifications` exists in queue contracts with dedupe key and DLQ policy | Contract only |
| Push queue producer | Missing | No | No | No | `NotificationService` emits outbox events but does not inject `QueueRegistryService` or enqueue `push-notifications` jobs | Blocked |
| Push queue processor | Placeholder | No | Queue execution only | Yes, but validates only | `queue-processors.ts` returns `validated_placeholder` for `push-notifications` | Blocked |
| Operational outbox | Partial | No delivery provider | Yes for outbox rows | Timer dispatch in API/service process | Notification outbox events are logged/marked processed; only audit gets a special sink | Lineage only |
| Mobile inbox | Partial | No push SDK | Client API only | No | `apps/mobile/lib/features/notifications/**` maps `/notifications` APIs | Backend durability blocks readiness |

## Provider Findings

### Push / Firebase / FCM

No real push provider is wired.

Evidence:

- `apps/api/src/modules/push/push.service.ts` returns local `{ pushed: true }`.
- `apps/api/src/modules/notifications/workers/push-notification.worker.ts` returns local `{ delivered: true, worker: "local-push-notification-worker" }`.
- `apps/api/src/modules/redis/queue-processors.ts` explicitly marks `push-notifications` as a provider-adapter skeleton.
- `apps/mobile/pubspec.yaml` does not include Firebase or push messaging dependencies.
- `apps/api/package.json` does not include `firebase-admin`, APNs, Expo push, or push-provider SDKs.
- Env examples do not define FCM, Firebase, APNs, Expo, VAPID, or push provider secrets.

Readiness: **blocked**.

### Email

No real email provider is wired.

Evidence:

- `apps/api/src/modules/email/email.service.ts` returns local `{ sent: true }`.
- No SMTP, SES, SendGrid, Mailgun, Postmark, Resend, or Nodemailer dependency was found.
- Env examples do not define SMTP or transactional email provider credentials.
- The email service is not registered in a module in the audited API source.

Readiness: **blocked if any production flow depends on email delivery**.

### SMS

No real SMS provider is wired.

Evidence:

- `apps/api/src/modules/sms/sms.service.ts` returns local `{ delivered: true }`.
- No Twilio, Termii, Africa's Talking, MessageBird, or SMS HTTP adapter was found.
- Env examples do not define SMS provider credentials.
- The SMS service is not registered in a module in the audited API source.

Readiness: **blocked if OTP, safety escalation, incident response, or critical patient/provider messaging depends on SMS**.

## Queue Processing Readiness

BullMQ infrastructure exists, but notification delivery is not wired through it.

What exists:

- `push-notifications` queue contract.
- Payload schema with `notificationId`, `userId`, `type`, `dedupeKey`, `sensitivePreviewPolicy`, `targetRoute`, and `requestedAt`.
- Payload-derived idempotency key: `notification:${dedupeKey}`.
- Retry policy defaults through `BULLMQ_ATTEMPTS`, `BULLMQ_BACKOFF_DELAY_MS`, and DLQ retention.
- Worker runtime role separation through `LIFENEST_QUEUE_RUNTIME_ROLE`.
- Worker readiness and DLQ scaffolding.

Missing execution paths:

- `NotificationService.enqueue()` does not enqueue a BullMQ `push-notifications` job.
- The `push-notifications` worker processor does not call `PushNotificationWorker`.
- `PushNotificationWorker` itself does not call FCM/APNs/Expo.
- Notification delivery success/failure does not flow from worker/provider receipts back into notification state.
- No device-token registry exists for resolving a `userId` to push targets.
- No quiet-hours scheduler exists to re-enqueue deferred notifications when `scheduledFor` arrives.

Queue readiness: **contract/scaffold only, not delivery-ready**.

## Delivery Guarantees

| Surface | Current Guarantee | What Is Missing |
| --- | --- | --- |
| In-app creation | API can create an in-memory notification record in the active process | Prisma persistence, restart hydration, cluster consistency |
| In-app read/list | API can list/read records from the same process memory | Durable storage, cross-pod visibility |
| Delivered status | API can mark status delivered manually or immediately when `deliverNow=true` | Proof of provider delivery, provider receipt id, provider timestamp |
| Failed status | API can mark failed manually | Provider failure propagation, retry policy tied to delivery attempts |
| Outbox lineage | Notification events can be recorded in operational outbox if Prisma is available | External dispatch sink for notification delivery |
| BullMQ retry/DLQ | Queue runtime supports retry/DLQ generally | Notification jobs are not produced and push processor is placeholder-only |
| Duplicate suppression | Queue contract has a dedupe key; outbox has idempotency keys | Notification record creation has no caller-supplied idempotency key and no durable unique constraint |

## Duplicate Notification Risks

1. **API retry duplicate risk**  
   `NotificationService.enqueue()` creates a new random notification id every call. There is no caller-supplied idempotency key, durable unique constraint, or business-key dedupe for notification creation.

2. **Multi-pod duplicate visibility risk**  
   Records are process-local. Two API pods can hold different notification maps for the same user.

3. **Outbox duplicate semantics are lineage-only**  
   Outbox idempotency keys prevent duplicate outbox rows for the same generated notification id/status/action. They do not prevent duplicate notification records because the notification id is generated before outbox enqueue.

4. **Queue dedupe exists but is unused**  
   `push-notifications` defines `dedupeKey`, but `NotificationService` never enqueues jobs to that queue.

5. **Manual delivered/read/failed transitions can race across pods**  
   Because notification records are not durable, status updates are only meaningful in the process that currently holds the record.

6. **Provider duplicate delivery cannot be controlled yet**  
   No provider message id, device token registry, provider receipt, retry attempt record, or delivery attempt table exists.

## Missing Credentials

No active notification provider credentials were found in env examples or runtime code.

Missing for push:

- Firebase service account / credentials
- FCM server credentials
- APNs credentials or key material
- Expo push configuration, if Expo is chosen
- Web push VAPID keys, if web push is chosen

Missing for email:

- SMTP host/user/password
- SES credentials, or
- SendGrid/Mailgun/Postmark/Resend API keys

Missing for SMS:

- Twilio/Termii/Africa's Talking/MessageBird credentials
- Sender ids / templates
- Delivery callback secrets

Present but infrastructure-only:

- `REDIS_URL`
- `BULLMQ_PREFIX`
- `LIFENEST_QUEUE_RUNTIME_ROLE`
- `PUSH_NOTIFICATIONS_CONCURRENCY`
- BullMQ retry/DLQ settings

## Production Blockers

1. **No external notification providers are integrated.**
2. **Notification records are not durable.**
3. **Push queue producer is missing.**
4. **Push queue processor is placeholder-only.**
5. **No Firebase/FCM/APNs/Expo dependency, credentials, token registry, or adapter exists.**
6. **Email and SMS services return local success without provider I/O.**
7. **Delivery status can be marked without real delivery proof.**
8. **Deferred notifications are not scheduler-backed.**
9. **No provider callback/receipt ingestion exists for email, SMS, or push.**
10. **No duplicate-safe notification idempotency contract exists at API enqueue time.**
11. **No healthcare privacy-safe push payload enforcement exists beyond the reserved queue field `sensitivePreviewPolicy`.**
12. **No production alerting exists for notification backlog, failed delivery attempts, or provider outage because real delivery attempts do not exist yet.**

## Critical Defect Assessment

No code changes were made beyond this audit document.

The audit found production blockers, but they are architectural/provider-readiness gaps rather than a small critical defect that can be safely patched inside an audit thread. Wiring real notification delivery requires provider selection, credentials, durable notification persistence, token management, idempotency, worker dispatch, delivery receipts, and healthcare privacy policy decisions.

## Recommended Launch Boundary

Safe to claim:

- In-app notification UI/API scaffolding exists.
- Notification pacing logic exists.
- Notification outbox lineage exists where Prisma/outbox is available.
- BullMQ queue contracts reserve a future push delivery lane.

Unsafe to claim:

- Real push notifications.
- Firebase/FCM readiness.
- Real email delivery.
- Real SMS delivery.
- Durable notification inbox.
- Restart-safe notification state.
- Worker-backed provider delivery.
- Duplicate-safe provider notification delivery.

## Minimum Work Before Production Notification Claims

1. Add durable `Notification` and `NotificationDeliveryAttempt` persistence.
2. Add API enqueue idempotency key support and durable duplicate protection.
3. Add user/device token registry with revocation and privacy boundaries.
4. Choose and wire push provider: FCM/APNs/Expo.
5. Choose and wire email provider.
6. Choose and wire SMS provider if SMS is required.
7. Enqueue `push-notifications` jobs from `NotificationService`.
8. Replace placeholder push queue processor with a provider-backed worker.
9. Record provider message ids, delivery attempts, failures, and callbacks.
10. Ensure safe generic notification payloads for healthcare-sensitive updates.
11. Add deferred notification scheduler for `scheduledFor`.
12. Add backlog/failure/receipt observability and launch runbooks.
