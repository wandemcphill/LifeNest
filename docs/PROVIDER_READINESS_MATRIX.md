# LifeNest Provider Readiness Matrix

Thread: P - External Provider Readiness  
Audit date: 2026-06-04  
Scope: static provider wiring audit across runtime environment checks, API services, Render blueprint, storage, payments, realtime, queues, search, messaging, and observability surfaces. This document does not add provider integrations or change product behavior.

## Status Legend

| Status | Meaning |
| --- | --- |
| Fully Wired | Runtime code connects to or depends on the real provider/service path, with fail-closed env validation or readiness checks. |
| Partially Wired | Internal domain/runtime scaffolding exists, but launch still depends on missing external calls, missing provider operations, or incomplete deployment configuration. |
| Stub | Code returns local success, local intent metadata, or placeholder results without real provider I/O. |
| Missing | Provider appears in launch scope or env/docs, but no active runtime integration was found. |

## Launch Table

| Provider | Category | Status | Launch Blocking? | Evidence | Required Before Launch |
| --- | --- | --- | --- | --- | --- |
| Postgres | Infrastructure | Fully Wired | Yes | `DATABASE_URL` is strict-required; Prisma service connects through generated Prisma Client; Prisma schema and migrations exist; Render blueprint provisions Postgres. | Provision real Postgres, run migrations, keep Prisma readiness gate enabled, verify backups/restore. |
| Redis | Infrastructure | Fully Wired | Yes | `REDIS_URL` is strict-required; BullMQ queues, workers, scheduler leases, queue metrics, and dead-letter queues use Redis. | Provision real Redis/Key Value with no-eviction policy, verify BullMQ readiness, monitor queue/DLQ depth. |
| Paystack | Payments | Partially Wired | Yes for real payment collection | Payment transactions, webhook receipts, signatures, reconciliation, audit/outbox, and Prisma persistence exist. `PaystackProvider.initializeTransaction()` only shapes a checkout URL and does not call Paystack. | Add real Paystack transaction initialization/verification APIs, provider idempotency, live credential validation, callback URL validation, and provider reconciliation import. |
| Korapay | Payments | Partially Wired | Yes for real payment collection | Same internal payment durability as Paystack. `KorapayProvider.initializeTransaction()` only shapes a checkout URL and webhook signature helpers. | Add real Korapay charge/initialize/verify APIs, live credential validation, provider idempotency, callback validation, and reconciliation import. |
| LiveKit | Realtime | Partially Wired | Yes if real consultations use video | Room media token service signs LiveKit-compatible JWTs and fails closed when `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, or `LIVEKIT_WS_URL` are missing. | Add LiveKit env vars to launch manifests, verify room join/media flows, decide whether room creation/recording/webhook lifecycle must be provider-backed. |
| Email | Messaging | Stub | Conditional; blocking for production notification/email requirements | `EmailService.sendWelcomeEmail()` returns `{ sent: true }`; no SMTP, SES, SendGrid, or retryable external provider path found. | Select provider, add real delivery adapter, delivery receipts, retries, failure states, and secret validation. |
| Push | Messaging | Stub | Conditional; blocking for reliable mobile push | `PushService` and `PushNotificationWorker` return local delivered/pushed results; BullMQ push queue has contracts but processor is placeholder/local. | Add FCM/APNs/Expo provider adapter, token registry, durable delivery receipts, retry policy, and privacy-safe payload enforcement. |
| SMS | Messaging | Stub | Conditional; blocking if OTP/safety escalation depends on SMS | `SmsService.sendOtp()` returns `{ delivered: true }`; no Twilio/Termii/Africa's Talking/etc. provider found. | Select provider, add OTP/safety SMS delivery adapter, receipt verification, rate limits, and failure/retry handling. |
| Cloudflare R2 | Storage | Source-wired, not live-certified | Yes for real uploads/attachments/media | R2/S3-compatible adapters issue SigV4 signed URL intents and server-side object PUT/GET/DELETE for worker media objects when configured. | Certify live credentials, bucket/CORS/lifecycle policy, object verification, CDN behavior, checksum enforcement, quarantine/delete drills, and mobile upload UX. |
| AWS S3 / S3-compatible | Storage | Stub | Yes if chosen as object store | Storage policy supports `s3_compatible`, but no AWS SDK/S3 client or object operations were found. | Same as R2: implement real signing/object adapter and lifecycle enforcement. |
| OpenSearch | Search | Missing | Conditional; blocking for production-scale search/discovery claims | `OPENSEARCH_NODE` appears in env/docs, but API search uses in-process `SearchService` memory index and no OpenSearch client/runtime consumer was found. | Add OpenSearch adapter, mappings, index migrations, worker-backed indexing, cache invalidation, and health checks. |
| Telemetry | Analytics/Observability | Partially Wired | Conditional for controlled launch operations | Structured JSON runtime logging and correlation propagation exist; package lock includes OpenTelemetry API, but no exporter/backend integration was found. | Configure log shipping/telemetry backend, trace sampling policy, PHI-safe redaction, and alert routing. |
| Metrics | Analytics/Observability | Partially Wired | Conditional for controlled launch operations | `/ops/observability/metrics` exposes internal queue/outbox/payment/moderation/trust/wallet snapshots; no Prometheus/OpenTelemetry metrics exporter found. | Add metrics exporter or hosted APM integration, dashboards, alerts, retention, and incident thresholds. |

## Launch Blockers

1. Real payment launch is blocked until Paystack/Korapay perform real provider initialization and verification calls. Current payment durability protects local records and webhook processing, but it does not create a provider charge.
2. Render/staging launch must explicitly provide payment secrets. Runtime validation requires `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `KORAPAY_SECRET_KEY`, and `KORAPAY_WEBHOOK_SECRET`; the Render blueprint does not list those keys.
3. Real consultation video is blocked unless real LiveKit credentials are added to launch manifests and an end-to-end media join flow is validated.
4. Real media, replay, and clinical attachment launch is blocked by object storage stubs. Storage returns policy and object-key intent metadata only; no upload/download signed URL is produced.
5. Real external messaging is blocked by local-success email, push, and SMS services. Queue contracts exist for push, but no external push provider is called.
6. Production-grade search/discovery is blocked by missing OpenSearch runtime integration. Search works as an in-process index and will not survive horizontal scale or restart as an external search system.
7. Operational monitoring is not externally provider-ready. Internal logs and metrics exist, but there is no configured telemetry, metrics exporter, alerting backend, or hosted dashboard integration.

## Optional Providers

| Provider | Optionality |
| --- | --- |
| R2 vs S3-compatible storage | Choose one real object storage backend for launch; both do not need to be active. At least one is required for production uploads/attachments/media. |
| OpenSearch | Optional for narrow API boot, but not optional for production search/discovery claims or horizontally scaled search correctness. |
| Email/SMS/Push | Individually optional only if product launch disables flows that depend on them. At least one reliable out-of-band channel is recommended for healthcare incident operations. |
| Telemetry/metrics backend | Optional for source build, but required for controlled real-world launch operations and incident response confidence. |

## Fake Providers

| Provider/Surface | Why It Is Fake or Stubbed |
| --- | --- |
| `PaystackProvider.initializeTransaction()` | Builds a local `https://checkout.paystack.com/{reference}` URL and metadata; no Paystack API call. |
| `KorapayProvider.initializeTransaction()` | Builds a local `https://checkout.korapay.com/pay/{reference}` URL and metadata; no Korapay API call. |
| `EmailService.sendWelcomeEmail()` | Returns local `sent: true`; no external email provider. |
| `SmsService.sendOtp()` | Returns local `delivered: true`; no SMS provider. |
| `PushService.sendPushNotification()` | Returns local `pushed: true`; no mobile push provider. |
| `PushNotificationWorker.sendNotification()` | Returns local `delivered: true` with worker label `local-push-notification-worker`; no FCM/APNs/Expo provider. |
| `StorageService` provider adapter | Selects local, R2, or S3-compatible providers; returns signed URL intents when configured and reports `writesObjects: true` for supported providers. |
| `SystemHealthService.checkInfrastructure()` | Returns static `postgres`, `redis`, and `websocket` healthy labels; this is not a real dependency health probe. |

## Dead Code or Dormant Provider References

| Provider/Variable | Status |
| --- | --- |
| `OPENSEARCH_NODE` | Dormant/dead for current API runtime; no OpenSearch client consumer found. |
| `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY` | Dormant until a real R2/S3 adapter exists. Current storage service only reports credential status. |
| `PAYSTACK_PUBLIC_KEY`, `KORAPAY_PUBLIC_KEY` | Present in env examples, but no API runtime use was found in provider initialization. |
| OpenTelemetry dependency | Package lock includes `@opentelemetry/api`, but no exporter/backend configuration was found. |

## Provider-Specific Notes

### Payments

Payment domain durability is ahead of provider readiness. `PaymentService` maintains local maps, hydrates from Prisma, persists `PaymentTransaction`, `PaymentWebhookReceipt`, and reconciliation reports, emits operational outbox events, and verifies provider webhook signatures. This is useful internal infrastructure, but it should not be described as live payment readiness until provider-side initialize/verify/reconcile calls are wired and tested.

### Realtime

The room media token path is not fake: it produces signed LiveKit-style JWTs with short TTLs and clinical roles. It is still only partially wired because launch manifests need LiveKit credentials and because room lifecycle, recording, webhook handling, and provider availability are not validated by this audit.

### Storage

Storage has strong policy scaffolding: private/public buckets, TTLs, checksum requirements, moderation and scan flags, object keys, and visibility constraints. It intentionally does not write objects or sign URLs today.

### Search

Search/discovery safety checks exist inside the in-process search stack, including approved/verified/moderation-safe indexing constraints. OpenSearch remains absent as a real external provider.

### Observability

Runtime logs, correlation IDs, outbox metrics, queue metrics, incident snapshots, and reconciliation summaries exist as API/runtime surfaces. External telemetry and metrics providers remain unconfigured.

## Validation Results

Validation commands requested for this thread:

| Command | Result |
| --- | --- |
| `npm run check:runtime-env` | Passed. `LifeNest runtime env example check passed.` |
| `npm run check:api:direct` | Passed. 192 tests passed, 0 failed, duration 94658.8553 ms. |
