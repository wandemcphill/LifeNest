# Render Environment Template

This template lists production-required values for a Render Blueprint deployment. It is not a `.env` file to commit with real secrets. Render should store secrets in the Blueprint environment group or service-level environment settings.

`render.yaml` already provisions `DATABASE_URL`, `REDIS_URL`, generated `JWT_SECRET`, generated `ENCRYPTION_KEY`, and service-specific runtime roles for the staging Blueprint. The manual values below are still required before a strict Render deployment can run successfully.

## Shared Required Variables

```env
NODE_ENV=staging
LIFENEST_RUNTIME_ENV_VALIDATION=strict

# Render resource URLs
# If using render.yaml, these are injected from the Render Postgres and Redis resources.
DATABASE_URL=<from Render Postgres connectionString>
REDIS_URL=<from Render Key Value connectionString>

# Queue/runtime identity
BULLMQ_PREFIX=lifenest-render-staging
LIFENEST_INSTANCE_ID=<render-service-name>

# API origins
CORS_ORIGINS=https://<your-lifenest-api>.onrender.com,https://<your-admin-or-mobile-web-origin>

# Auth/session secrets
JWT_SECRET=<render-generated-or-secret-manager-strong-random-value>
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_IN_DAYS=30

# Data encryption
ENCRYPTION_KEY_ID=render-staging-v1
ENCRYPTION_KEY=<32-byte-base64-or-64-char-hex-secret>

# Payment secrets required by strict runtime validation
PAYSTACK_SECRET_KEY=<paystack-secret-key>
PAYSTACK_WEBHOOK_SECRET=<paystack-webhook-secret>
KORAPAY_SECRET_KEY=<korapay-secret-key>
KORAPAY_WEBHOOK_SECRET=<korapay-webhook-secret>

# Auth hardening and rate limits
AUTH_RATE_LIMIT_BACKEND=redis
LIFENEST_RATE_LIMIT_PREFIX=lifenest:render:staging:rate
PIN_FRESHNESS_MS=300000
AUTH_RECOVERY_WINDOW_MS=600000
AUTH_ARGON2_MEMORY_COST=19456
AUTH_ARGON2_TIME_COST=2
AUTH_ARGON2_PARALLELISM=1
AUTH_BCRYPT_FALLBACK_COST=12
```

## API Service Variables

```env
LIFENEST_QUEUE_RUNTIME_ROLE=api
PORT=10000
```

## Worker Service Variables

```env
LIFENEST_QUEUE_RUNTIME_ROLE=worker
PORT=10000
WORKER_HEALTH_PORT=10000
```

## Scheduler Service Variables

```env
LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler
PORT=10000
WORKER_HEALTH_PORT=10000
```

## Required If Rooms Media Is Enabled

The current room token service uses LiveKit and requires all three values below when room media tokens are enabled.

```env
LIVEKIT_API_KEY=<livekit-api-key>
LIVEKIT_API_SECRET=<livekit-api-secret>
LIVEKIT_WS_URL=wss://<your-livekit-host>
LIFENEST_RTC_TOKEN_TTL_SECONDS=600
```

## Optional Payment Public Keys

```env
PAYSTACK_PUBLIC_KEY=<paystack-public-key>
KORAPAY_PUBLIC_KEY=<korapay-public-key>
```

## Optional Storage Policy Values

These values are not enough to make uploads production-ready by themselves. The storage provider is source-wired for local/R2/S3-compatible signed URLs and server-side object execution, but launch still requires live credential, bucket policy, CORS, CDN, object verification, and upload/delete lifecycle drills.

```env
OBJECT_STORAGE_PROVIDER=cloudflare_r2
OBJECT_STORAGE_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
OBJECT_STORAGE_REGION=auto
OBJECT_STORAGE_ACCESS_KEY_ID=<r2-or-s3-access-key>
OBJECT_STORAGE_SECRET_ACCESS_KEY=<r2-or-s3-secret-key>
OBJECT_STORAGE_PRIVATE_BUCKET=lifenest-private
OBJECT_STORAGE_PUBLIC_BUCKET=lifenest-public
OBJECT_STORAGE_PRIVATE_PREFIX=media/private
OBJECT_STORAGE_SIGNED_URL_TTL_SECONDS=900
OBJECT_STORAGE_MAX_SIGNED_URL_TTL_SECONDS=3600
MEDIA_MAX_UPLOAD_BYTES=2147483648
MEDIA_MAX_DURATION_SECONDS=7200
MEDIA_ALLOWED_MIME_TYPES=video/mp4,video/quicktime,image/jpeg,image/png,application/pdf
```

## Optional Queue Tuning

```env
BULLMQ_ATTEMPTS=3
BULLMQ_BACKOFF_DELAY_MS=5000
BULLMQ_DEAD_LETTER_RETENTION_DAYS=7
BULLMQ_REMOVE_COMPLETE_AGE_SECONDS=86400
BULLMQ_REMOVE_COMPLETE_COUNT=1000
BULLMQ_REMOVE_FAIL_AGE_SECONDS=604800
BULLMQ_REMOVE_FAIL_COUNT=5000
REPLAY_PROCESSING_CONCURRENCY=2
MEDIA_TRANSCODING_CONCURRENCY=2
PUSH_NOTIFICATIONS_CONCURRENCY=5
MODERATION_EVENTS_CONCURRENCY=3
PROTECTED_TRANSACTION_TIMEOUTS_CONCURRENCY=1
PROTECTED_TRANSACTION_TIMEOUTS_QUEUE_INTERVAL_MS=60000
VISIT_SAFETY_NO_CHECKOUT_CONCURRENCY=1
VISIT_SAFETY_NO_CHECKOUT_QUEUE_INTERVAL_MS=300000
HEALTHCARE_MARKETPLACE_OPS_CONCURRENCY=1
HEALTHCARE_MARKETPLACE_OPS_QUEUE_INTERVAL_MS=3600000
```

## Optional Operational Tuning

```env
LIFENEST_PRISMA_READINESS_CHECK=true
LIFENEST_LOG_FORMAT=json
PAYMENT_WEBHOOK_INBOX_LEASE_MS=300000
ESCROW_RELEASE_ATTEMPT_HYDRATE_LIMIT=1000
ESCROW_STALE_RELEASE_PENDING_MINUTES=30
VISIT_SAFETY_MIN_DURATION_SECONDS=180
VISIT_SAFETY_MAX_DURATION_SECONDS=21600
VISIT_SAFETY_NO_CHECKOUT_GRACE_SECONDS=7200
VISIT_SAFETY_ABSOLUTE_NO_CHECKOUT_SECONDS=28800
VISIT_SAFETY_HYDRATE_SESSION_LIMIT=1000
VISIT_SAFETY_HYDRATE_LOG_LIMIT=5000
```

## Do Not Use For Current Render Runtime

These variables are stale, duplicated, or local-only for the current repository state.

```env
# Legacy or duplicate
KORA_SECRET_KEY=<legacy-korapay-fallback-only>
ALLOWED_ORIGINS=<duplicate-of-CORS_ORIGINS>
QUEUE_RUNTIME_ROLE=<legacy-runtime-role-fallback>
QUEUE_ROLE=<legacy-runtime-role-fallback>
OPENSEARCH_NODE=<not-consumed-by-current-api-runtime>

# Local Compose/certification only
POSTGRES_USER=<local-only>
POSTGRES_PASSWORD=<local-only>
POSTGRES_DB=<local-only>
POSTGRES_PORT=<local-only>
REDIS_PORT=<local-only>
NGINX_PORT=<local-only>
CERT_POSTGRES_PORT=<local-only>
CERT_REDIS_PORT=<local-only>
STAGING_POSTGRES_PORT=<local-only>
STAGING_REDIS_PORT=<local-only>
LIFENEST_TURBULENCE_API_URL=<certification-runner-only>
LIFENEST_TURBULENCE_WORKER_READY_URLS=<certification-runner-only>
LIFENEST_TURBULENCE_SCHEDULER_READY_URLS=<certification-runner-only>
```

## Manual Render Steps

1. Create the Blueprint from `render.yaml`.
2. Add the four payment secrets manually before first deploy: `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `KORAPAY_SECRET_KEY`, `KORAPAY_WEBHOOK_SECRET`.
3. Add LiveKit variables if room media is included in staging validation: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_WS_URL`.
4. Trigger deploy and confirm `https://<api-service>.onrender.com/api/ready`.
5. Confirm worker and scheduler readiness through internal/private service checks or the staging certification runner.
6. Do not mark uploads, email, push, Cloudinary, or OpenSearch as production-ready from env configuration alone.
