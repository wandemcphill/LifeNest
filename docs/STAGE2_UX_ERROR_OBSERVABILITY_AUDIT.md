# Stage 2 UX, Error, and Observability Audit

Scope: source-level UX/error/observability sweep for production-blocking copy,
dead-end states, unsafe placeholder wording, legacy canon wording, and workflow
observability gaps.

## Patched Low-Conflict Issues

- Mobile route previews no longer tell users that a production feature is "not
  implemented yet"; planned routes now state that the production workflow is
  unavailable until backend contracts and review gates are complete.
- Hospital directory labels no longer expose placeholder wording in service
  titles; the subtitles retain the clinical-review limitation.
- Practitioner verification no longer titles the screen as a placeholder; the
  body still makes the review gate explicit.
- Home feed review-gated items now use "review pending" copy instead of
  placeholder labels in user-facing metadata and status badges.

## Blockers Left For Owning Lanes

- Notification provider delivery remains a production observability blocker:
  docs show email/SMS/push are still stub or placeholder-backed, and durable
  external delivery evidence is not available in this lane.
- Media/transcoding workers remain placeholder/contract-level in the existing
  readiness docs. That affects user-visible upload progress, retries, and admin
  incident diagnosis.
- Several clinical, prescription, crisis, parent/guardian, and NextGen flows are
  intentionally review-gated placeholders. This lane did not convert those into
  production flows because they require product, safety, clinical, and backend
  ownership decisions.
- Admin and mobile files are actively being edited by other workers. This lane
  avoided broad rewrites and did not change existing admin runtime behavior.

## Suggested Main-Thread Verification

```sh
npm run check:mobile-contract-parity
npm run check:phase1
npm run check:hardening
npm run check:smoke
```

Optional targeted Flutter verification, if the main thread is already running
Flutter checks:

```sh
npm run check:flutter
```
