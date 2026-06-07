import 'package:flutter/painting.dart';

/// LIFENEST SPACING · RADIUS · ELEVATION TOKENS.
///
/// Base unit = 4. The radius scale is deliberately SOFTER than the old 8px-everywhere
/// system — large, friendly corners (Airbnb/Headspace) are a core part of the refresh.
class LifeNestSpace {
  LifeNestSpace._();

  static const double x0 = 0;
  static const double xxs = 2;
  static const double xs = 4;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16; // default gutter
  static const double xl = 20;
  static const double xxl = 24;
  static const double x3 = 32;
  static const double x4 = 40;
  static const double x5 = 48;
  static const double x6 = 64;

  /// Standard screen edge padding.
  static const double screenGutter = 20;

  /// Min tap target (a11y).
  static const double tapTarget = 48;

  /// Height of the global bottom nav (excl. safe-area inset).
  static const double bottomNavHeight = 64;
}

class LifeNestRadius {
  LifeNestRadius._();

  static const double sm = 10; // chips, small tags
  static const double md = 16; // buttons, inputs
  static const double lg = 22; // cards (default)
  static const double xl = 28; // hero / sheet tops
  static const double pill = 999; // pills, avatars, the Spark
}

/// Soft, warm, low-spread shadows. On a district surface, pass the lane's
/// `glowColorValue` as [tint] so cards glow in-lane instead of neutral grey.
class LifeNestElevation {
  LifeNestElevation._();

  /// Resting card. tint=null → warm neutral.
  static List<BoxShadow> e1({Color? tint}) => <BoxShadow>[
    BoxShadow(
      color: tint ?? const Color(0x0F1C1A17),
      blurRadius: 16,
      offset: const Offset(0, 6),
      spreadRadius: -4,
    ),
  ];

  /// Raised / hovered / pressed-up.
  static List<BoxShadow> e2({Color? tint}) => <BoxShadow>[
    BoxShadow(
      color: tint ?? const Color(0x141C1A17),
      blurRadius: 28,
      offset: const Offset(0, 12),
      spreadRadius: -6,
    ),
  ];

  /// Floating (sheets, the center NestReel action, toasts).
  static List<BoxShadow> e3({Color? tint}) => <BoxShadow>[
    BoxShadow(
      color: tint ?? const Color(0x1F1C1A17),
      blurRadius: 40,
      offset: const Offset(0, 20),
      spreadRadius: -8,
    ),
  ];
}
