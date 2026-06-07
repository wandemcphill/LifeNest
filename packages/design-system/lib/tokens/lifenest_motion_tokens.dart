import 'package:flutter/animation.dart';

/// LIFENEST MOTION TOKENS.
///
/// Philosophy: "just enough." Motion is functional + ONE delight per lane.
///   • Money/data screens: NO decorative motion (Robinhood restraint).
///   • Wellness contexts: breathing easing (Headspace).
///   • Rewards/streaks: a spring pop + haptic (Duolingo).
///
/// ALWAYS gate decorative/looping motion on MediaQuery.disableAnimations
/// (reduce-motion). The Spark and skeletons already do this.
class LifeNestMotion {
  LifeNestMotion._();

  // ── Durations ─────────────────────────────────────────────────────────────
  static const Duration instant = Duration(milliseconds: 100);
  static const Duration fast = Duration(milliseconds: 180);
  static const Duration base = Duration(milliseconds: 240);
  static const Duration slow = Duration(milliseconds: 360);
  static const Duration deliberate = Duration(
    milliseconds: 520,
  ); // District Flood
  static const Duration breathe = Duration(
    milliseconds: 4000,
  ); // idle wellness loop

  // ── Curves ──────────────────────────────────────────────────────────────
  /// Emphasized decelerate — the house default for entrances & shared elements.
  static const Curve standard = Cubic(0.2, 0.0, 0.0, 1.0);
  static const Curve entrance = Cubic(0.05, 0.7, 0.1, 1.0);
  static const Curve exit = Cubic(0.3, 0.0, 0.8, 0.15);
  static const Curve breatheCurve = Curves.easeInOut;

  /// Reward pop — overshoots then settles (use with a 1-shot controller + haptic).
  static const Curve spring = Cubic(0.34, 1.56, 0.64, 1.0);
}

/// Named signature transitions (implement as documented in
/// LIFENEST_COMPONENTS_AND_IA.md §Motion). Reserved here for discoverability.
class LifeNestSignatureMotion {
  LifeNestSignatureMotion._();

  /// District Flood: tapped hub card's colour sweeps across the screen as the
  /// lane opens. ClipPath circular reveal from the card centre, [deliberate]/[standard].
  static const String districtFlood = 'district-flood';

  /// Spark Drop: the spark falls into the nest on splash/first paint. [slow]/[entrance].
  static const String sparkDrop = 'spark-drop';

  /// Reward Pop: streak/goal/payment-success burst. [base]/[spring] + medium haptic.
  static const String rewardPop = 'reward-pop';

  /// Breathe: idle scale 1.0→1.02 on a focus card. [breathe]/[breatheCurve], reduce-motion off.
  static const String breathe = 'breathe';
}
