# .gitignore Recommendations

**Status:** Applied to `/.gitignore` during this hygiene pass.

## Problem with the original `.gitignore`

The original file (18 lines) covered the common cases but had three gaps and one
latent trap:

| Issue | Effect |
|---|---|
| No `.tmp/` rule | **387** transient scratch files were committable, including a bundled **Redis Windows distribution** (`redis-server.exe`, `*.dll`), **Redis data dumps** (`*.rdb`, `*.aof`), `*.pid` files, and ~345 compiled test `.js` files. |
| No `logs/` rule | `logs/` was only incidentally excluded because its sole file matched `*.log`; any non-`.log` file dropped there would be committed. |
| `.env.production.example` not whitelisted | It matches `.env.*` and was **silently ignored** — the production template could never be committed. |
| No IDE / OS / Next.js / cache rules | `.vscode/`, `.idea/`, `.DS_Store`, `Thumbs.db`, `.next/`, `.turbo/` etc. were uncovered. |

> ⚠️ **Inline-comment trap:** git only treats `#` as a comment at the **start** of a
> line. A first draft used inline comments (`​.tmp/   # scratch`) which git parsed as
> literal patterns matching nothing — `.tmp/` stayed committable. The shipped file puts
> every comment on its own line. Verify rule changes with `git check-ignore <path>`.

## Coverage added

- **Transient/scratch:** `.tmp/`, `tmp/`, `*.pid`, `*.rdb`, `*.aof`
- **Logs:** `logs/` (in addition to existing `*.log`)
- **Build output:** `.next/`, `out/` (in addition to existing `dist/`, `build/`, `*.tsbuildinfo`)
- **Caches:** `.turbo/`, `.cache/`, `*.lcov` (in addition to existing `coverage/`)
- **IDE / local machine:** `.vscode/`, `.idea/`, `*.iml`, `*.swp`, `*.swo`, `*~`
- **OS files:** `.DS_Store`, `._*`, `Thumbs.db`, `ehthumbs.db`, `desktop.ini`
- **Env whitelist fix:** added `!.env.production.example`

## Preserved from the original (unchanged behaviour)

`node_modules/`, `dist/`, `build/`, `.dart_tool/`, `.flutter-plugins`,
`.flutter-plugins-dependencies`, `.packages`, `coverage/`,
`apps/mobile/test/failures/`, `.env`, `.env.*` + example whitelist, `*.log`,
`*.tsbuildinfo`.

## Explicitly NOT ignored (must stay version-controlled)

- All source: `apps/**`, `packages/**` (TypeScript, Dart, TSX).
- All `.env*.example` templates (placeholders only — see sanitization report).
- Golden images `apps/mobile/test/goldens/*.png` (test fixtures, intentionally tracked).
- Config: `package.json`, `package-lock.json`, `docker-compose*.yml`, `render.yaml`,
  `.dockerignore`, `.github/**`, `infrastructure/**`.
- Docs: `docs/**`, `architecture/**`, `platform-docs/**`.

## Verification performed

```
git check-ignore .tmp/g3-packages/redis/tools/redis-server.exe   -> ignored
git check-ignore logs/                                           -> ignored
git check-ignore apps/mobile/build/                              -> ignored
git check-ignore .env.production.example                         -> NOT ignored (committable)
```

Committable file count (`git ls-files --others --exclude-standard`) dropped from
**1209 → 822** after the fix; **0** binaries (`.exe/.dll/.rdb/.pid`) and **0**
`node_modules` paths remain in the committable set.
