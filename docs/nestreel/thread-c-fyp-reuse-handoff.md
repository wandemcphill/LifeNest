# Thread C - NestReel FYP/Reels Extraction Handoff

Date: 2026-06-01

Thread C found usable source in:

- Vidzi: `C:\Users\ayomc\Desktop\VIDZI\vidzi_app`
- FlipTrybe: `C:\Users\ayomc\Desktop\FLIPTRYBE.inc\Fliptrybe`

Candidate artifacts are under:

- `artifacts/nestreel/source-audit/`
- `artifacts/nestreel/reuse-candidates/`

Do not wire these candidates directly. They are sanitized extraction candidates meant to guide Thread A/B implementation.

## Handoff to Thread A

Thread A should define backend contracts before UI integration:

- Feed payload shape and cursor semantics.
- Moderation-approved visibility filter.
- Provider/pharmacy/organization trust states.
- Signed media URL freshness behavior.
- Idempotent event recording for impression, view, watch, swipe, report, share, and not-interested.
- Rank weights that avoid virality and commerce pressure.

## Handoff to Thread B

Thread B should only adapt UI after Thread A contracts are stable:

- Use candidate controller patterns for paging, preloading, watch tracking, and swipe.
- Use candidate mobile PageView pattern for LifeNest mobile if relevant.
- Keep all candidate files as references; do not import from `artifacts`.

## Non-Negotiable Exclusions

- No cart/checkout/offer/basket/payment/escrow logic.
- No marketplace product or shortlet routes.
- No premium/luxury/hot-deal ranking.
- No seller leaderboard or viral growth boost.
- No stale offline reel display without moderation revalidation.
