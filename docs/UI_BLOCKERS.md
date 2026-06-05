# LifeNest UI Blockers

Date: 2026-05-26
Owner: UI Thread 10
Status: ACTIVE
Last verification command: `node scripts\check-canon.mjs` - passed after docs governance sync
Unresolved blockers: full router selection and review-gated sensitive-flow approvals are listed below. Live browser reachability is verified; deterministic Flutter goldens remain the screenshot source of truth.

## Blockers

| ID | Area | Type | Affected files/screens | Current workaround | Required action | Status | Next review |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BLOCK-001 | Flutter project | missing manifest | all mobile runtime/analyzer/test work | resolved by `apps/mobile/pubspec.yaml` | maintain minimal dependency strategy | resolved | if dependencies change |
| BLOCK-002 | Analyzer | dependency resolution | all Flutter imports | resolved by manifest and local design-system package | keep `flutter analyze` green | resolved | every wave |
| BLOCK-003 | Screenshots | runtime preview | all UI previews | Flutter golden artifacts at 360x800, 768x1024, and 1280x900 are synced into `docs/claude/screenshots`; `node scripts/sync-claude-screenshots.mjs`, `npm run check:claude-screenshots`, and `npm run check:mobile-web:strict` are available | maintain golden and Claude screenshot sync | resolved for deterministic review; live browser capture optional | every UI handoff |
| BLOCK-004 | Router | architecture decision | deep links and global navigation | 80-route dispatcher is active with 22 effective scaffolded routes, 40 planned route-preview routes, and 18 review-gated placeholders | choose or confirm routing package/pattern before replacing the lightweight dispatcher | open for full router | before production navigation refactor |
| BLOCK-005 | Review gates | product/legal/clinical/safeguarding approval | NextGen, crisis, clinical, prescription, and parent/guardian flows | static/review-gated placeholders only | approve final copy, escalation behavior, data contracts, and release criteria | open | before release-ready sensitive flows |

## Non-Backend Scope

Backend/contract needs belong in `docs/UI_BACKEND_DEPENDENCIES.md`, not here.
