# Offline Tolerance & Low-Connectivity Design

Status: Draft v1 · Last updated: 2026-07

Nigerian clinics and pharmacies face intermittent **power and internet**. If the
app/console is unusable offline, institutions churn and consumers lose trust.
This is an **adoption gate**, not a nice-to-have. The good news: LifeNest's
architecture is already well-suited to it.

## The asset we already have

- **Idempotency keys throughout** the money and booking paths (validated: wallet,
  tips, payouts, bookings). An action taken offline can be **replayed** on
  reconnect through the same idempotent endpoint **without double-charging or
  double-booking**.
- **`operational-outbox`** — a durable async/queue pattern already in the API.
- Consumer app **already renders offline states** ("showing saved data", low-
  bandwidth continuity, reduced-motion) and sizes/compresses images
  (`LifeNestNetworkImage` uses `?w=&q=`).

## Principles

1. **Read from cache offline.** Donor card, eligibility result, education, saved
   drives, service catalog, today's bookings/inventory must render without a
   network.
2. **Queue idempotent writes.** Offline bookings/inventory/pledges queue locally
   and replay through idempotent endpoints on reconnect. No new money rails.
3. **Model mutable counters as ledgers.** **Inventory = append-only movement
   ledger**, not an absolute editable number — two staff editing stock offline
   then **merge naturally** (same philosophy as the wallet ledger). Strong
   recommendation; decide at schema time.
4. **Honest UI.** Clear "offline — will sync" states; never silently drop writes.
5. **Degrade, don't die.** v1 = graceful degradation, **not** full offline-first
   (which is a later, expensive bet).

## Client specifics

### Consumer app (Flutter)
- Extend existing offline snapshots/caches (the `awareness` repo already has a
  fallback snapshot) to donor card, eligibility, education, credits balance.
- Local write queue → replay via idempotent endpoints.

### Institution Console (Next.js, evolving `apps/admin`)
- Ship as a **PWA with a service worker**: installable on desktop, caches the app
  shell + critical data (bookings/inventory), shows offline state, queues writes.
- Optimistic writes with a **sync queue**; conflicts resolved via the movement-
  ledger model where possible; last-write-wins only for non-critical metadata.

## Low-bandwidth & fallback

- Keep payloads small; lazy-load; reuse the sized-image discipline.
- **SMS fallback** (module: `sms`) for critical alerts — emergency blood alerts
  (Phase 2) and booking confirmations when push/data is unavailable.
- Data-lite mode: text-first views already exist as "static/low-bandwidth"
  variants; keep them.

## Sync & conflict rules

| Data | Strategy |
|---|---|
| Inventory | Movement ledger → merge (sum movements) |
| Bookings | Idempotent create; server is source of truth on conflict |
| Payments | Never offline-complete; queue intent, confirm online (escrow) |
| Life Credits | Ledger entries; idempotent; server-authoritative |
| Profile/metadata | Last-write-wins with timestamp |

## Phasing

- **Phase 1:** Console PWA + cache-read + queued idempotent writes + inventory-
  as-movements + extend consumer offline caches.
- **Phase 2:** SMS emergency fallback with Emergency Radius.
- **Later (if demanded):** full offline-first / local-first for the console.

## Testing

- Offline → queue → reconnect → replay: assert **no duplicates** (idempotency).
- Concurrent offline inventory edits → assert correct merged stock.
- Airplane-mode walkthroughs for the top consumer + console flows.
