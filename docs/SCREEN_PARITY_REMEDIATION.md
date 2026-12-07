# Screen and live-room parity remediation

Date: 2026-12-07

## Landed

- Video consultation bookings create a healthcare room and persist `Consultation.roomId`. The mobile lobby and session use that id. They do not invent `consult-{id}` and they do not call retired `POST /livekit/token`.
- Consultation patient LiveKit tokens can publish audio and video. Support-room patient tokens stay subscribe-only. Recording permission stays off.
- `GET /replays/:id` returns the stored replay for an authorized caller. `local://` sources process as `unavailable` with no invented 240p/480p/720p renditions.
- Admin finance lists unresolved refunds as `{ refunds, reconciliationCases }` and can run lookup reconcile. Authoritative not-found retry stays opt-in and defaults off.
- Admin verifications can approve or reject a request. A failed action stays on that row.
- Creator scheduling no longer posts a live room. The control reads “Creator live rooms are not available.”
- Routed Vively, NextGen, ThriveMen/FitCircle, MedSphere, consultation directory, and facility directory screens show an error when the API fails instead of bundled demo personas. Demo snapshots remain for unwired preview files and for screens opened without a repository.
- Shared contracts now name care-circle, auth recovery, consultation clinical reads, storefront order routes, and replay detail.

## Out of scope

- Creator go-live, viewer playback, RTMP/HLS, and LiveKit egress or a room-provisioning SDK
- Stage, raise-hand, and reaction product behavior
- Deleting preview-only Dart files that are already off the route dispatcher
- Render or Cloudflare production deploy
