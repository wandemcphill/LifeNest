import 'package:flutter/widgets.dart';

import 'lifenest_color_tokens.dart';

/// LIFENEST TYPOGRAPHY TOKENS.
///
/// Two-font system (both free, both on Google Fonts → wire via `google_fonts`):
///   • Display & headings: "Plus Jakarta Sans" (700/800) — rounded-geometric warmth
///     (the Headspace/Duolingo friendliness).
///   • Body, UI & numerics: "Inter" (400/500/600) — neutral clarity (Robinhood legibility).
///   • Money / metrics: Inter with TABULAR figures (fontFeatures: tnum) so digits
///     don't jitter as values change.
///
/// IMPLEMENTATION NOTE for the app:
///   Build these with GoogleFonts so the families are bundled, e.g.
///     GoogleFonts.plusJakartaSans(textStyle: LifeNestType.displayL)
///     GoogleFonts.inter(textStyle: LifeNestType.bodyM)
///   The styles below carry size/height/spacing/weight; the family is applied at
///   call-time (keeps this token file dependency-free).
class LifeNestType {
  LifeNestType._();

  static const String displayFamily = 'Plus Jakarta Sans';
  static const String textFamily = 'Inter';

  // Tabular figures for money/metric readouts.
  static const List<FontFeature> tabular = <FontFeature>[
    FontFeature.tabularFigures(),
  ];

  // ── Display (Plus Jakarta Sans 800) ──────────────────────────────────────
  static const displayXL = TextStyle(
    fontFamily: displayFamily,
    fontSize: 40,
    height: 1.10,
    fontWeight: FontWeight.w800,
    letterSpacing: -0.8,
    color: LifeNestColors.ink900,
  );
  static const displayL = TextStyle(
    fontFamily: displayFamily,
    fontSize: 32,
    height: 1.15,
    fontWeight: FontWeight.w800,
    letterSpacing: -0.6,
    color: LifeNestColors.ink900,
  );

  // ── Headings (Plus Jakarta Sans 700) ─────────────────────────────────────
  static const h1 = TextStyle(
    fontFamily: displayFamily,
    fontSize: 28,
    height: 1.20,
    fontWeight: FontWeight.w700,
    letterSpacing: -0.4,
    color: LifeNestColors.ink900,
  );
  static const h2 = TextStyle(
    fontFamily: displayFamily,
    fontSize: 22,
    height: 1.25,
    fontWeight: FontWeight.w700,
    letterSpacing: -0.2,
    color: LifeNestColors.ink900,
  );
  static const h3 = TextStyle(
    fontFamily: displayFamily,
    fontSize: 18,
    height: 1.30,
    fontWeight: FontWeight.w700,
    letterSpacing: 0,
    color: LifeNestColors.ink900,
  );

  // ── Body & UI (Inter) ────────────────────────────────────────────────────
  static const bodyL = TextStyle(
    fontFamily: textFamily,
    fontSize: 16,
    height: 1.50,
    fontWeight: FontWeight.w400,
    color: LifeNestColors.ink700,
  );
  static const bodyM = TextStyle(
    fontFamily: textFamily,
    fontSize: 14,
    height: 1.45,
    fontWeight: FontWeight.w400,
    color: LifeNestColors.ink500,
  );
  static const label = TextStyle(
    fontFamily: textFamily,
    fontSize: 13,
    height: 1.25,
    fontWeight: FontWeight.w600,
    letterSpacing: 0.1,
    color: LifeNestColors.ink700,
  );
  static const caption = TextStyle(
    fontFamily: textFamily,
    fontSize: 12,
    height: 1.35,
    fontWeight: FontWeight.w500,
    color: LifeNestColors.ink500,
  );
  static const micro = TextStyle(
    fontFamily: textFamily,
    fontSize: 11,
    height: 1.30,
    fontWeight: FontWeight.w600,
    letterSpacing: 0.4,
    color: LifeNestColors.ink400,
  );

  // ── Button labels (Plus Jakarta Sans 700 — chunky, Duolingo-confident) ───
  static const button = TextStyle(
    fontFamily: displayFamily,
    fontSize: 16,
    height: 1.0,
    fontWeight: FontWeight.w700,
    letterSpacing: 0.1,
  );

  // ── Money / metrics (Inter, tabular) ─────────────────────────────────────
  static const moneyXL = TextStyle(
    fontFamily: textFamily,
    fontSize: 36,
    height: 1.05,
    fontWeight: FontWeight.w700,
    letterSpacing: -1.0,
    fontFeatures: tabular,
    color: LifeNestColors.ink900,
  );
  static const moneyM = TextStyle(
    fontFamily: textFamily,
    fontSize: 18,
    height: 1.15,
    fontWeight: FontWeight.w600,
    fontFeatures: tabular,
    color: LifeNestColors.ink900,
  );
}
