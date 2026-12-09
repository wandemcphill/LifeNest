# LifeNest Design System

Updated: 2026-12-09
Status: Active Design Authority (Operations Console + Member Care Platform)
Research sources: Impeccable (`craft-floor.md`, `operate.md`), UI/UX Pro Max local design intelligence (`search.py`), and LifeNest's canonical district & clinical domain architecture.

---

## 1. Design Thesis

LifeNest is a **digital health, clinical care, pharmacy, and community trust platform**. Its visual identity must project **calm clinical authority, human warmth, and zero ambiguity** — never generic SaaS card templates or AI-generated dashboards.

Consistency across LifeNest comes from a shared visual grammar (surfaces, ink hierarchy, semantic status vocabulary, typographic discipline, and interaction clarity) — **not** forcing every screen into identical card grids or universal templates.

LifeNest operates across **two coordinated surface worlds**:

1. **Clinical & Trust Operations (`apps/admin`)** — *Operate mode*: high scan speed, dense structured tables, persistent domain-grouped sidebar navigation, monospace tabular identifiers and currency, explicit confirmation barriers on irreversible clinical or financial mutations, and zero promotional chrome.
2. **Member, Patient & Provider Platform (`apps/mobile` + `packages/design-system`)** — *Calm Care & Community mode*: warm paper surfaces (`#F7F5F0`), crisp pure-white elevated sheets (`#FFFFFF`) framed by subtle hairline borders, neutral deep clinical charcoal/pine defaults (so a pink district seed never bleeds onto clinical Health Vault, Consultations, Pharmacy, or Wallet workflows), and district accents applied deliberately only where district context adds meaning.

---

## 2. Color System

### Neutral Surface & Ink Hierarchy
| Token | Hex | Role |
| --- | --- | --- |
| `--ln-canvas` | `#F4F6F3` (Admin) / `#F7F5F0` (Mobile) | Primary page backdrop — warm alabaster/paper |
| `--ln-surface` | `#FFFFFF` | Elevated containers, tables, forms, cards |
| `--ln-well` | `#ECF0EA` (Admin) / `#EFECE5` (Mobile) | Recessed table headers, secondary nav, metadata wells |
| `--ln-border` | `#D7DFD5` (Admin) / `#E5E1D8` (Mobile) | 1px structural dividers and control hairlines |
| `--ln-border-strong` | `#B5C2B4` | Active inputs, hover borders, focusable buttons |
| `--ln-ink` | `#132019` | Primary headings, table values, high-emphasis labels (≥ 14:1 on white) |
| `--ln-ink-secondary` | `#39483F` | Body copy, form labels, secondary values (≥ 8.5:1 on white) |
| `--ln-muted` | `#5B6B61` | Timestamps, helper text, column headers (≥ 5.2:1 on white) |

### Brand & Clinical Action Accent
| Token | Hex | Role |
| --- | --- | --- |
| `--ln-pine` | `#143B2B` | Primary brand mark, primary action button fill, active navigation highlight |
| `--ln-pine-hover` | `#0E2C20` | Primary hover/pressed state |
| `--ln-teal` | `#1A6B52` | Active tab indicator, focus ring, interactive links, verified clinical cues |
| `--ln-teal-soft` | `#E6F3EE` | Selected row/tab wash, active nav pill background |

### Semantic Status Vocabulary
Every status badge uses soft tinted fill + crisp border + high-contrast ink (≥ 5.5:1) + subtle status dot — never color alone:
- **Approved / Active / Paid / Released / Verified**: bg `#E7F6EC`, border `#B4DEC2`, ink `#14532D`, dot `#16A34A`
- **In Review / Pending / Submitted / Processing**: bg `#FEF6E4`, border `#F2D28B`, ink `#78350F`, dot `#D97706`
- **Hold / Watch / Escalated / Expiring**: bg `#FFF0E5`, border `#F3BE98`, ink `#9A3412`, dot `#EA580C`
- **Rejected / Suspended / Revoked / Disputed / Failed / Critical**: bg `#FDECEC`, border `#F0B9B9`, ink `#991B1B`, dot `#DC2626`
- **Neutral / Expired / Archived / Closed**: bg `#EEF1EE`, border `#D2D8D2`, ink `#3F4B43`, dot `#6B7280`

### District Accents (`packages/design-system`)
District colors (`Vively #C96A8E`, `ThriveMen #1E6B9E`, `NextGen #7B5EA7`, `MedSphere #1A5F7A`, `HerbalNest #3D7A5C`, `FitCircle #C4622D`) are scoped strictly to district-specific surfaces and compact identity indicators — **never** used as the global Material 3 `ColorScheme.fromSeed` for clinical, pharmacy, wallet, or account screens.

---

## 3. Typography & Hierarchy

- **Admin UI Sans**: `Plus Jakarta Sans`, fallback `system-ui, -apple-system, "Segoe UI", sans-serif` — clean, high x-height, authoritative in dense tables and clinical labels.
- **Admin Monospace / Data**: `IBM Plex Mono`, fallback `ui-monospace, SFMono-Regular, Menlo, monospace` — used strictly for IDs, payment references, SHA-256 hashes, timestamps, and currency amounts with `font-variant-numeric: tabular-nums`.
- **Mobile Editorial & Clinical Pairing**: Warm serif display (`Georgia` / serif) reserved for intentional editorial welcome headers and prompt moments; clean sans (`DMSans` / system sans) for operational clinical controls, forms, lists, and records; tabular numerals for balances, dosage/vital metrics, and timestamps.
- **Fixed scale discipline**: Avoid gratuitous uppercase eyebrows/kickers above every heading; let clear page titles, breadcrumbs, and domain hierarchy carry context cleanly.

---

## 4. Anti-Patterns Eliminated

1. No generic 3px/4px vertical colored bar down the left side of rounded boxes (`border-left: 4px solid ...` cards).
2. No repeated 4-stat-card decorative dashboards or empty KPI strips.
3. No developer/testing probes placed above primary operational triage queues.
4. No ungrouped walls of stacked `<dl>` cards where a filterable, scannable `<table>` belongs.
5. No identical primary buttons stacked vertically in one form (every view has one clear primary action; secondary and destructive actions have distinct visual weight).
6. No irreversible clinical or financial mutations without an explicit confirmation barrier summarizing the action.
7. No uppercase eyebrow kickers above every heading or internal engineering implementation notes leaked into operator copy.
8. No emojis used as product iconography — crisp, consistent stroke SVGs (`apps/admin`) and Material rounded icons (`apps/mobile`).
