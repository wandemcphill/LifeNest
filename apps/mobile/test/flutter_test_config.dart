import 'dart:async';

import 'package:flutter_test/flutter_test.dart';

/// Global test harness configuration, auto-discovered by `flutter test`.
///
/// Continuous/looping animations (e.g. the shimmer in `LifeNestSkeletonBox`)
/// keep the frame scheduler permanently busy, so `tester.pumpAndSettle()` can
/// never reach an idle state and waits out its 10-minute default timeout. The
/// suite makes heavy use of `pumpAndSettle()`, which previously caused
/// `flutter test` to hang.
///
/// Reporting `disableAnimations: true` to every test makes motion-aware widgets
/// fall back to their static, reduced-motion presentation, so the scheduler
/// goes idle and `pumpAndSettle()` returns promptly. This mirrors the
/// accessibility "reduce motion" setting and changes nothing for production
/// users who have animations enabled.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  final binding = TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    binding.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
  });

  tearDown(() {
    binding.platformDispatcher.clearAccessibilityFeaturesTestValue();
  });

  await testMain();
}
