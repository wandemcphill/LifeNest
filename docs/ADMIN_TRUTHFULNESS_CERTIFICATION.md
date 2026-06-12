# Admin Dashboard Truthfulness Certification

**Thread:** AO — Admin Dashboard Truthfulness Certification
**Date:** 2026-06-12
**Goal:** No fabricated business metrics can be mistaken for real production data.
**Outcome:** Achieved. Every mock surface now renders an unmistakable `DEMO DATA — Not production metrics` banner above its metrics, and the dashboard hub no longer labels mock pages as "Live admin tool".

---

## Section 1 — Page Inventory & Classification

| Page | Route | Data source | API-backed? | Static/Mock? | Pre-fix label honesty |
|---|---|---|---|---|---|
| Dashboard (hub) | `/` | nav cards | n/a | n/a | **Misleading** — tagged 6 mock pages as "live" |
| Revenue / Finance | `/revenue` | `modules/finance/platform-revenue.ts` (hardcoded `{12000000, 7000000, 5000000}`) | No | **Mock** | Mislabeled live |
| Reports | `/reports` | `useState(initialReports)` static seed; `ReportsService.resolveReport` is a stub | No | **Mock** | Mislabeled live |
| Rooms | `/rooms` | `modules/rooms/live-rooms` static seed | No | **Mock** | Mislabeled live |
| Hospitals | `/hospitals` | `modules/hospitals/hospital-approvals` static seed | No | **Mock** | Mislabeled live |
| Support Escalations | `/support-escalations` | `EscalationSystem().queue` static | No | **Mock** | Mislabeled live |
| Verifications | `/verifications` | `pendingProfessionals` static seed (live API exists but unused by page) | No (page) | **Mock** | Mislabeled live |
| Moderation | `/moderation` | `moderation.api.ts` (`fetch*` + `useAdminAuth`) | **Yes** | Real | OK |
| Observability | `/observability` | `observability.api.ts` (`fetch*` + `useAdminAuth`) | **Yes** | Real | OK |
| Trust / Protected Transactions | `/protected-transactions` | `admin-api.ts` typed client | **Yes** | Real | OK |
| Auth / Login | `/auth/login` | `admin-api.ts` login | **Yes** | Real | OK |

**Summary:** 4 real (API-backed), 6 mock (static-seed), 1 hub (navigation).

---

## Section 2 — Remediation (Option B: clear labeling)

All six mock pages were remediated with **Option B** (visible labeling) rather than Option A (wire to API), because no production endpoints exist for these specific surfaces yet and silent removal would hide the operational intent. No silent fabricated numbers remain.

A reusable component was created:
- `apps/admin/src/components/MockDataBanner.tsx` — a high-contrast amber banner (`DEMO DATA` badge + `Not production metrics.` headline + page-specific detail), `role="status"` for assistive tech.

It was inserted **above the metrics/charts** on every mock page:

| Page | Banner detail |
|---|---|
| Revenue | "Revenue, payout, and commission figures are static placeholders, not derived from the wallet ledger." |
| Reports | "This report queue is seeded with sample cases and is not connected to the moderation backend." |
| Rooms | "Room counts, participants, and live status are sample data, not real-time room telemetry." |
| Hospitals | "The hospital onboarding queue is seeded with sample partners and is not connected to provider records." |
| Support Escalations | "This escalation queue is sample data and is not connected to the live support system." |
| Verifications | "This review queue is seeded with sample professionals and is not wired to the verification backend. The live verification API exists but is not used by this page." |

**Dashboard hub corrected:** the six mock cards were reclassified from `readiness: 'live'` → `readiness: 'static'`, which renders the existing amber "Static module" pill, and each `detail` now ends with "Demo data — not production metrics." The genuinely API-backed cards (Moderation, Observability, Protected Transactions and its TrustCore aliases) remain `'live'`.

---

## Section 3 — Visual Safety

- The `MockDataBanner` is a 2px amber-bordered bar with an 8px left accent, a solid `DEMO DATA` badge, and bold "Not production metrics." text — visually distinct from every real metric card on the page.
- It is rendered **before** any metric/summary/chart section, so it cannot be scrolled past unseen above the fold.
- The dashboard hub now visually flags each mock destination with the amber "Static module" pill, so operators are warned **before** navigating in.

---

## Section 4 — Validation

```
npm --workspace apps/admin run build
```

- **TypeScript/JSX compilation:** `✓ Compiled successfully` — all edits type-check.
- **Full build with API base URL set:** `✓ Generating static pages (13/13)` — all routes built, including the six modified mock pages and the dashboard.
- **Note:** a bare `next build` (no env) fails in the **pre-existing, untouched** `/protected-transactions` page because its API client throws when `NEXT_PUBLIC_ADMIN_API_BASE_URL` / `NEXT_PUBLIC_LIFENEST_API_BASE_URL` is unset outside development. This is an environment requirement, not a defect introduced by this thread; building with the staging base URL set produces a clean 13/13 build.

---

## Section 5 — Result

### Files changed
- `apps/admin/src/components/MockDataBanner.tsx` (new) — reusable banner
- `apps/admin/src/pages/revenue/index.tsx` — banner added
- `apps/admin/src/pages/reports/index.tsx` — banner added
- `apps/admin/src/pages/rooms/index.tsx` — banner added
- `apps/admin/src/pages/hospitals/index.tsx` — banner added
- `apps/admin/src/pages/support-escalations/index.tsx` — banner added
- `apps/admin/src/pages/verifications/index.tsx` — banner added
- `apps/admin/src/pages/index.tsx` — six mock cards reclassified `live` → `static` with demo-data detail
- `docs/ADMIN_TRUTHFULNESS_CERTIFICATION.md` (new)

### Build result
`✓ Compiled successfully` + `✓ Generating static pages (13/13)` with `NEXT_PUBLIC_ADMIN_API_BASE_URL` set. No build issues introduced by these changes.

### Remaining mock surfaces (now all clearly labeled)
- Revenue, Reports, Rooms, Hospitals, Support Escalations, Verifications — each displays `DEMO DATA — Not production metrics` and is tagged "Static module" on the hub.

No unlabeled fabricated metrics remain anywhere in the admin app.

---

## Final Status

| Requirement | Status |
|---|---|
| Inventory complete | ✅ 11 surfaces classified |
| Every non-real page labeled | ✅ 6/6 mock pages |
| Visible "DEMO DATA / Not production metrics" above charts | ✅ |
| Dashboard hub stops claiming mock pages are live | ✅ |
| No silent fabricated numbers | ✅ |
| Admin build passes | ✅ (13/13 with API base URL) |

**Goal met: no fabricated business metric can be mistaken for real production data.**
