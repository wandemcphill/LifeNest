# Repository Sanitization Report

**Role:** Release Engineering Lead
**Objective:** Make the repository safe for the first authoritative commit.
**Constraints honoured:** No deploy, no product-behaviour changes, no application-logic
refactor, no business-rule changes. Repository hygiene only.

**Date:** 2026-06-05
**Repo:** `LifeNestOmegaMerged` (branch `master`, no prior commits — genuine first commit)

---

## 1. Untracked file audit & classification

Initial state: the entire tree is untracked (1209 non-ignored files via
`git ls-files --others --exclude-standard`). Classification below; the `.gitignore` fix
(section 2) moves categories B–F out of the committable set.

| Class | Category | Members (representative) | Disposition |
|---|---|---|---|
| **A** | **Must Commit** | `apps/{admin,api,mobile}` source (TS/TSX/Dart), `packages/{config,contracts,design-system}`, `docs/`, `scripts/` (`*.mjs`,`*.ps1`), `infrastructure/` (Dockerfiles, k8s, nginx), `architecture/`, `platform-docs/`, `.github/workflows/`, `package.json`, `package-lock.json`, `docker-compose*.yml`, `render.yaml`, `.dockerignore`, `.gitignore`, `README.md`, `*.env*.example`, `apps/mobile/test/goldens/*.png` | **Commit** (allowlist, §6) |
| **B** | **Generated build output** | `apps/mobile/build/` (48.9 MB), `apps/mobile/.dart_tool/` (34.8 MB), `packages/design-system/.dart_tool/`, `dist/`, `build/`, `apps/admin/tsconfig.tsbuildinfo`, `.next/` | **Ignore** |
| **C** | **Cache** | `node_modules/` (admin, api, root), `.dart_tool/`, `.flutter-plugins*`, `.packages`, `coverage/`, `.turbo/`, `.cache/` | **Ignore** |
| **D** | **Logs** | `apps/mobile/flutter_01.log`, `flutter_02.log`, `flutter_web_8094.{err,out}.log`, `logs/`, `.tmp/**/redis.std*.log` | **Ignore** |
| **E** | **Temporary files** | **`.tmp/`** (387 files): bundled Redis Windows binaries (`redis-server.exe`, `msys-*.dll`), Redis data (`dump.rdb`, `appendonly.aof.*`, `*.pid`), compiled test `.js`; `apps/mobile/test/failures/` | **Ignore** |
| **F** | **Local machine files** | `*.pid`, `.vscode/`, `.idea/`, `.DS_Store`, `Thumbs.db` (none present yet — pre-empted) | **Ignore** |
| **G** | **Unknown / needs decision** | `artifacts/` (216), `README_merged.md`, `README_v2.md`, `OMEGA_MERGE_COMPLETE.md` | See §3 & §5 |

### Key findings
1. **`.tmp/` is the dominant pollution** — 387 transient files, including a **checked-in
   Redis Windows distribution** (6 `.exe` + 5 `.dll`) and **Redis runtime data dumps**
   (`.rdb`/`.aof`/`.pid`). None belong in source control. Was **not** ignored originally.
2. **No secrets anywhere.** A pattern scan (private keys, `AKIA…`, `sk_live_`/`pk_live_`,
   `ghp_…`, `AIza…`, Slack tokens) over **1176** committable text files returned **CLEAN**.
   No real `.env` (non-`.example`) files exist in the tree.
3. **`.env.production.example` was silently un-committable** — `.gitignore` matched it via
   `.env.*` without a whitelist entry. Fixed.
4. Application source (`apps/`, `packages/`) is clean: largest committable file < 73 KB,
   **0** stray `node_modules`, **0** binary blobs after the fix.

---

## 2. `.gitignore` fix

Rewritten and applied. Full rationale in
[GITIGNORE_RECOMMENDATIONS.md](GITIGNORE_RECOMMENDATIONS.md). Added coverage for `.tmp/`,
`logs/`, `coverage/`+caches, Next.js/build caches, Flutter generated trees, `node_modules`,
IDE files, OS files, and the `!.env.production.example` whitelist fix.

**Result:** committable set **1209 → 822 files**; **0** binaries / `node_modules` remain.
A first-draft inline-comment bug (git ignores inline `#`) was caught and corrected; rules
verified with `git check-ignore`.

---

## 3. Artifact review — `artifacts/` (216 files)

| Group | Files | Nature | Decision | Rationale |
|---|---|---|---|---|
| `artifacts/turbulence/` | 192 | Chaos/turbulence **certification run reports** — JSON, many in timestamped run dirs (e.g. `g5b-20260601151733-40hu8/`), plus `*-current.json` / `*-final.json` snapshots | **Ignore** (archive snapshots externally) | Machine-generated, reproducible run output. Timestamped run dirs are pure ephemera. If certification evidence must be retained, archive to an artifact store / release attachment — not the source tree. |
| `artifacts/staging/` | 2 | `g4a/g5a-runtime-current.json` runtime snapshots | **Ignore** | Generated runtime snapshots; reproducible. |
| `artifacts/nestreel/` | 14 | **Human-authored** design artifacts: reuse-candidate `.ts/.dart/.tsx`, `source-audit/*.md`, contract summaries | **Archive** (optionally commit under `docs/`) | Has lasting reference value but is not a build input. Safe to commit; recommended to relocate into `docs/` if kept, rather than a top-level `artifacts/`. |
| `artifacts/parallel-thread-coordination/` | 8 | Coordination ledgers / handoff notes (`.md` + status `.json`) | **Archive** | Process/working history, not build inputs. Retain outside the authoritative tree or move to `docs/` if desired. |

**Recommendation for the initial commit:** exclude `artifacts/` wholesale from the first
authoritative commit (none of it is a build input or source of truth). It is safe content
(no secrets), so this is a cleanliness decision, not a safety one. Add `artifacts/` to
`.gitignore` *or* deliberately curate `nestreel/` + `parallel-thread-coordination/` into
`docs/` in a follow-up — left out of the §2 ignore rules so the choice stays explicit.

---

## 4. Environment file review

All five env files are **`.example` templates with placeholder values only — no secrets**.

| File | Lines | Content | Recommendation |
|---|---|---|---|
| `.env.example` | 50 | Local dev defaults; secrets are `"replace-with-…"`, payment keys empty | **Commit** |
| `.env.production.example` | 46 | Prod inventory; secrets are `replace-with-secret-manager-value` | **Commit** (now whitelisted — see §1.3) |
| `.env.staging.example` | 31 | Staging; obvious fake keys (`sk_test_…placeholder`, encryption key = all-`1`s) | **Commit** |
| `.env.certification.example` | 37 | Certification; fake `sk_test_…placeholder`, encryption key = all-`2`s | **Commit** |
| `.env.render.example` | 68 | Render reference inventory; values are descriptive (`"generated by Render…"`, `sync:false`) | **Commit** |

- **Rename:** not needed — naming is consistent (`.env.<env>.example`).
- **Split:** not needed.
- **Real env files:** ignored by `.gitignore` (`.env`, `.env.*` minus the whitelist). None
  present on disk. Continue to **never** commit real `.env*`.

**Verdict: commit all five `.example` files; no secret exposure.**

---

## 5. Duplicate READMEs / merge cruft

`README.md` (146 lines) is the authoritative top-level README. `README_merged.md` (21) and
`README_v2.md` (14) are merge-fragment leftovers describing subsets;
`OMEGA_MERGE_COMPLETE.md` (21) is a one-off merge status note. All are harmless text (no
secrets) but committing three conflicting READMEs is poor hygiene.

**Recommendation:** commit `README.md` only; treat the other three as merge cruft to delete
or fold into `README.md` in a follow-up (content edit — out of scope here). Excluded from
the §6 allowlist as **exceptions**.

---

## 6. Final verdict & staging commands

# ✅ SAFE FOR INITIAL COMMIT WITH EXCEPTIONS

The repository can be committed without caches, local-machine files, generated output,
secrets, or transient artifacts **once the (already-applied) `.gitignore` fix is in place**
and the explicit allowlist below is used.

**Exceptions (deliberately excluded from the first commit):**
1. `artifacts/` — generated/process output; archive separately (§3).
2. `README_merged.md`, `README_v2.md`, `OMEGA_MERGE_COMPLETE.md` — merge cruft (§5).

### Explicit allowlist staging commands

> Do **not** use `git add .`. The commands below add only vetted paths. The applied
> `.gitignore` additionally protects against junk inside these directories.

```bash
# --- source ---
git add apps/ packages/

# --- docs (includes the three reports from this pass) ---
git add docs/ architecture/ platform-docs/

# --- tooling & infra ---
git add scripts/ infrastructure/ .github/

# --- root config ---
git add package.json package-lock.json
git add docker-compose.yml docker-compose.staging.yml docker-compose.certification.yml
git add render.yaml .dockerignore .gitignore

# --- environment templates (placeholders only) ---
git add .env.example .env.production.example .env.staging.example .env.certification.example .env.render.example

# --- authoritative readme ---
git add README.md
```

PowerShell-equivalent (same paths):
```powershell
git add apps/ packages/ docs/ architecture/ platform-docs/ scripts/ infrastructure/ .github/
git add package.json package-lock.json docker-compose.yml docker-compose.staging.yml docker-compose.certification.yml render.yaml .dockerignore .gitignore
git add .env.example .env.production.example .env.staging.example .env.certification.example .env.render.example README.md
```

### Pre-commit verification

```bash
# Confirm nothing junk slipped in:
git status --short | grep -E '^A ' | grep -E '\.(exe|dll|rdb|pid|aof|log)$'   # expect: empty
git status --short | grep -iE 'node_modules|/build/|\.dart_tool|\.tmp/|\.next/' # expect: empty
git diff --cached --name-only | wc -l                                          # sanity-check count

# Confirm exceptions are NOT staged:
git diff --cached --name-only | grep -E '^(artifacts/|README_merged|README_v2|OMEGA_MERGE)'  # expect: empty
```

---

## Success criteria — met

- [x] No caches committed (`node_modules`, `.dart_tool`, `.turbo`, `coverage`)
- [x] No local-machine files (IDE/OS rules added; `.pid` ignored)
- [x] No generated output (`build/`, `.next/`, `dist/`, `*.tsbuildinfo`)
- [x] No secrets (1176-file scan CLEAN; only placeholder `.example` templates)
- [x] No transient artifacts (`.tmp/` Redis binaries & dumps ignored; `artifacts/` excluded)
- [x] No feature / deployment / infrastructure changes — hygiene only

## Companion documents
- [GITIGNORE_RECOMMENDATIONS.md](GITIGNORE_RECOMMENDATIONS.md)
- [FLUTTER_TIMEOUT_INVESTIGATION.md](FLUTTER_TIMEOUT_INVESTIGATION.md)
