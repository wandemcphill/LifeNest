# Flutter Timeout Investigation

**Scope:** Why `flutter analyze` and `flutter test` exceed their command timeouts in
`apps/mobile`. Investigation only — no broad fixes applied (per task constraints).

**App under test:** `apps/mobile` (`lifenest_mobile`), Dart SDK `>=3.11.0 <4.0.0`.
- `lib/`: 108 Dart files (~1.3 MB) — largest file 72.9 KB / 2160 lines. Normal.
- `test/`: 57 files.
- Dependencies: `crypto`, `socket_io_client`, local path package
  `packages/design-system`. Dev: `flutter_test` only.

---

## Summary of findings

| Command | Result | Root cause |
|---|---|---|
| `flutter test` | **Hangs** | Perpetual `AnimationController..repeat()` in a shared skeleton-loader primitive; `pumpAndSettle()` (71 calls) never settles and waits to its 10-minute default timeout. |
| `flutter analyze` | **Completes, but ~19 min** (1131 s analyzer + ~24 min wall) | Analyzer walks generated/build trees (`build/` 48.9 MB, `.dart_tool/` 34.8 MB) with **no `analysis_options.yaml` `exclude:`**, plus resolves the local path package. "No issues found" — purely slow, not erroring. |

The candidate causes from the brief were checked:
- **Hanging package** — ✅ confirmed (skeleton animation primitive, see below). `socket_io_client` is *not* the cause; no init-time socket connect found in `lib`.
- **Generated code loop** — ❌ ruled out. No `build_runner`/`freezed`/`json_serializable`; **0** `*.g.dart` / `*.freezed.dart` / `*.mocks.dart` files.
- **Giant test suite** — ❌ ruled out as primary. 57 files is moderate; the suite would finish quickly if it did not hang.
- **Analyzer recursion** — ✅ contributing (analyzer crawling generated trees; see analyze section).
- **Dependency issue** — partial. Local path dependency `design-system` adds analyzer scope but is small (4 Dart files).

---

## 1. `flutter test` — root cause: perpetual animation defeats `pumpAndSettle`

### The hanging primitive
`apps/mobile/lib/core/widgets/lifenest_primitives.dart:347`

```dart
class _LifeNestSkeletonBoxState extends State<LifeNestSkeletonBox>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1500),
    )..repeat();          // <-- never-ending animation
  }
```

`..repeat()` schedules frames **forever**. `LifeNestSkeletonBox` is a shimmer/skeleton
placeholder shown during loading states across the app.

### Why it makes the suite hang
`WidgetTester.pumpAndSettle()` pumps frames until the scheduler has *no* pending frame,
then returns — otherwise it waits up to a **10-minute** default timeout and throws.
A widget tree containing an active `..repeat()` controller **always** has a pending
frame, so `pumpAndSettle()` can never settle.

- The test suite contains **71** `pumpAndSettle()` calls (`test/*.dart`).
- Any test that renders a screen in its loading/skeleton state and then calls
  `pumpAndSettle()` stalls for the full 10-minute timeout before failing.
- A handful of such tests is enough to push a full `flutter test` run far past any
  CI or 2-minute command timeout.

### Mitigating detail
The primitive honours reduced motion:
```dart
final reduceMotion = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
if (reduceMotion) { return _SkeletonDecor(...); }   // static, no animation
```
But Flutter's test binding leaves `disableAnimations = false` by default, so tests
only avoid the hang if they explicitly wrap the widget in
`MediaQuery(data: MediaQueryData(disableAnimations: true), …)`. The navigation/golden
tests do not.

### Confirming evidence
- `test/fyp_reels_shell_test.dart` deliberately uses single `tester.pump()` (not
  `pumpAndSettle`) while holding a pending `Completer` — the author already knew
  `pumpAndSettle` would hang against unsettled UI. Other suites do not take this care.
- `test/app_shell_golden_test.dart` calls `pumpAndSettle()` then `matchesGoldenFile(...)`;
  goldens exist (`test/goldens/*.png`), so failures here would be image mismatches, not
  the hang — the hang originates from the skeleton animation, not golden I/O.

### Recommended direction (NOT applied)
- In `_LifeNestSkeletonBoxState`, gate `..repeat()` on
  `!WidgetsBinding.instance.platformDispatcher.accessibilityFeatures.disableAnimations`,
  or expose a test seam; **or**
- Have widget tests render under `MediaQueryData(disableAnimations: true)` and/or replace
  `pumpAndSettle()` with bounded `pump(Duration(...))` for screens with shimmer loaders.

---

## 2. `flutter analyze` — root cause: analyzer crawling generated trees (no exclude)

### Observed behaviour
A bounded run (`CI=true; flutter analyze --no-pub`) returned:
```
Analyzing mobile...
No issues found! (ran in 1131.0s)      # ~18.9 minutes
EXIT=0   ELAPSED=1435 s                  # ~24 minutes wall (incl. startup)
```
During the run, idle (`CPU = 0`) long-running `dart` analysis processes were observed —
consistent with prior `flutter analyze` / `flutter test` attempts that were killed by
timeout leaving stalled analysis servers behind.

### Why it is slow
- There is **no `apps/mobile/analysis_options.yaml`**, so the analyzer uses defaults
  with **no `exclude:` block**. It therefore indexes the package root including the large
  generated trees that live beside `lib/`:
  - `apps/mobile/build/` — **48.9 MB**
  - `apps/mobile/.dart_tool/` — **34.8 MB**
- The local path dependency `packages/design-system` widens analysis scope (small, but
  adds a second package + its own `.dart_tool`).
- Net result: 112 source files take ~19 minutes because the analyzer is doing far more
  I/O/indexing than the source tree warrants. It is **slow, not broken** ("No issues
  found").

### Recommended direction (NOT applied)
Add `apps/mobile/analysis_options.yaml`:
```yaml
analyzer:
  exclude:
    - build/**
    - .dart_tool/**
    - "**/*.g.dart"
```
and ensure stale `dart`/analysis-server processes are not left running between attempts.
Expected analyze time after exclusion: seconds, not minutes.

---

## Hygiene note (in scope for this thread)
`build/` (48.9 MB) and `.dart_tool/` (34.8 MB) are generated output and are now covered
by `.gitignore` — they must never enter the repository. They are also the trees inflating
`flutter analyze`; excluding them from the analyzer (above) is a code change for a later
thread, not repository hygiene.
