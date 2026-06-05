# LifeNest UI Failure States

Date: 2026-05-25
Owner: UI QA
Status: ACTIVE
Last verification command: local repo inspection
Unresolved blockers: some final destinations and provider policies need product/Codex decisions.

## Auth And Session

| Scenario | UI behavior |
| --- | --- |
| REST token expired | Try refresh, retry original action, then show sign-in required if refresh fails |
| Live room token expired | Keep shell visible, show "Reconnecting securely...", pause privileged controls, refresh/reconnect, restore or move to read-only/exit |
| Device/session revoked | Explain sign-in is required and preserve safe drafts where possible |

## Creator Upgrade

Required states: eligible, not eligible, payment pending, payment failed, rental active, rental expired, verification required, cannot host yet, retry payment, view reason.

## Verification

Required states: not started, draft, submitted, pending review, additional info required, approved, rejected, suspended, expired if applicable, resubmit/appeal placeholder if supported.

## Support Groups

Required states: anonymous participant, moderator-visible safety context if role exists, thread-only, audio request pending, stage request pending, declined, expired, cancelled, safety escalation started.

## Replays

Required states: recording, processing, ready, locked, unlocked, failed, retry requested, creator notified, subscriber notified where applicable, unavailable.

## Payments And Wallet

Required states: secure payment starting, pending, failed, provider unavailable, retry, transaction under review, payout pending, payout failed, reconciliation mismatch.

## Storefronts

Required states: empty catalog, product pending review, inventory unavailable, checkout blocked, payment failed, order pending, order fulfilled, logistics delayed, separate store and owner rating unavailable.

## Offline

Allowed degraded states: cached replay metadata, saved searches, previous notifications, profile/preferences display, safe support drafts.

Hard fail states: payments, consultation booking, live rooms, stage/audio requests, verification submission, checkout, crisis escalation submission.
