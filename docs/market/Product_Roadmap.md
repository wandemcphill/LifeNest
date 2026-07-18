# 12 — Product Roadmap

*Evidence basis: the repo's own Production Approval Board (`docs/PRODUCTION_APPROVAL_BOARD.md`, 2026-07-17, superseding a 2026-06-12 board), `LIFENEST_OVERVIEW.md` §6, plus direct grep/read of `apps/api/src/modules` for stubbed/incomplete code. A targeted TODO/FIXME grep across `apps/api/src/modules` returned no matches — this codebase does not use TODO comments as its gap-tracking convention, so the "genuinely stubbed" items below come from reading module behavior directly. Last verified 2026-07-18.*

This roadmap is deliberately narrow in method: every item is either (a) a gap the repo's own current board states explicitly, or (b) something this read directly observed as incomplete in code. Nothing below is a speculative feature invented for this document unless the section header says so.

## 1. Near-term — infrastructure rehearsal, not code (source: `docs/PRODUCTION_APPROVAL_BOARD.md`, "Conditionally Approved" / "What remains before GA")

**All code-level work is approved as of the 2026-07-17 board** — API typecheck/build, the full direct test suite (612 tests, 0 failed), wallet/escrow/payment durability, commission settlement, paid room-access enforcement, and CORS configuration (real admin/mobile-web-preview origins, no longer placeholders) are all confirmed. Mobile `flutter analyze`: 0 issues (was 60). `flutter test`: 278 passed, 0 failed (was 44 failures). What's left is proof against live infrastructure, not further engineering:

| Gap | What it blocks | Evidence |
|---|---|---|
| **Deploy lag** | `main` is ahead of the live Render API; new Console/economy endpoints (including the monetization levers documented in `09-revenue-model.md`) do not work in production until a redeploy + `prisma migrate deploy` runs the pending migrations, including `UserDevice` | `docs/PRODUCTION_APPROVAL_BOARD.md` |
| **No live boot/restart/outage rehearsal** | API, worker, scheduler, Postgres, and Redis/BullMQ have not been proven to survive a restart/outage simulation together in a live environment | `docs/PRODUCTION_APPROVAL_BOARD.md` |
| **R2 and LiveKit not exercised against real credentials** | Signed-object upload/download/delete and real token-minting/room-join have source-level proof but no live-credential rehearsal | `docs/PRODUCTION_APPROVAL_BOARD.md` |
| **No production email sending domain** | OTP/transactional email cannot deliver until a DNS-verified sending domain exists; accepted as a known limitation by the product owner | `docs/PRODUCTION_APPROVAL_BOARD.md` |
| **Alert webhook / backup-restore proof not exercised live** | Fatal-error alerting and disaster-recovery restore have code/config in place but no live-fire proof | `docs/PRODUCTION_APPROVAL_BOARD.md` |
| **Firebase / push notification credentials pending a mobile release** | Push notifications cannot fire in production until these are supplied and a mobile release ships to populate real FCM tokens | `docs/PRODUCTION_APPROVAL_BOARD.md` |

**Priority read (analyst judgment on sequencing, not a repo fact):** the deploy lag is the most load-bearing item — every verified-in-code capability (commission engine, verification/role-elevation, coin conversion) is inert to real users until the live API catches up to `main`. The remaining items are independently fixable in parallel and do not block each other.

## 2. Partially implemented — built but not fully wired

- **Feature-flag enforcement**: the flag primitives (service, guard, decorator, controller) exist and are actively applied via `@RequireFeature` on 6 controllers (organizations, org-commerce, eligibility, donor, life-credits, assistant) — so Life Network/Console-adjacent surfaces are flag-gated in practice. What is **not** flag-gated: the core clinical path (consultations, prescriptions, lab orders, pharmacy verification). This is narrower than a blanket "not wired" claim — it's wired for one surface, not the other.
- **Creator posting fees** (see `09-revenue-model.md` lever #4): the config class (`PostingFeeConfig`) is fully implemented, validated, and admin-settable, but ships with all three post-type fees defaulting to 0 — a deliberate "built but off" state per its own code comments, not a bug.
- **Subscription auto-renewal**: explicitly documented as an intentional product decision not to build (per `LIFENEST_OVERVIEW.md` §2), included here for completeness since it affects the subscription revenue lever's long-run revenue durability, but it is not a "gap" in the sense of unfinished work — it is a stated scope exclusion.

## 3. Planned / not in code

Nothing in the sources examined (overview §6, and the code read for this document) describes a committed, dated future feature beyond closing the five known gaps in §1. There is no product backlog or feature-flag-gated "not yet released" feature discovered during this read that goes beyond what is already implemented. Any claim of a planned feature beyond §1 would be unfounded speculation and is intentionally omitted.

## 4. Speculative / strategic suggestions (explicitly the analyst's own view, not a repo fact)

The items below are **not derived from any code comment, TODO, or overview statement** — they are logical next builds an analyst would suggest given the architecture already in place (the commission-policy engine, the verification/role-elevation pipeline, the durable wallet ledger). They should be weighted accordingly in any investment memo.

- **Feature-flag rollout tooling**: since the enforcement guard already exists (§2), the natural next step is a percentage-rollout or cohort-targeting UI in the admin panel, so new commission-policy categories or new verticals can be trialed on a subset of users before a full cutover — this would directly leverage the `CommissionPolicyService`'s category system without further backend rearchitecture.
- **Real-usage instrumentation before any revenue projection is attempted**: given §4 of `09-revenue-model.md` (no production data exists), the highest-value near-term work for investor reporting specifically is usage/revenue telemetry on the already-implemented levers — not new monetization mechanisms. The mechanism side of the business is ahead of the measurement side.
- **Posting-fee activation as a reversible pricing experiment**: because `PostingFeeConfig` is fully built and admin-toggleable at runtime, turning it on for a cohort would be a low-engineering-cost way to test a fifth revenue lever without a deploy — this is a suggestion, not a plan found in the repo.

## 5. Explicit non-goals stated in the repo (for contrast, not roadmap items)

- Subscription auto-renewal (intentional, per `LIFENEST_OVERVIEW.md` §2).
- Cashable Life Credits (intentional — loyalty currency only, never withdrawable, per `LIFENEST_OVERVIEW.md` §2).

These are included so the roadmap is not misread as omitting them by accident — both are deliberate product boundaries, not backlog items.
