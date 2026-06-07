import 'dart:ui';

/// LIFENEST COLOUR TOKENS — the shared, non-district foundation.
///
/// Architecture is two-tier:
///   1. This file = the neutral "house" — warm ink + warm paper + the Ember Gold
///      master brand accent + semantic colours. Used everywhere, lane-agnostic.
///   2. district_registry.dart = the six lane colours that flood in contextually.
///
/// Neutrals are intentionally WARM (a hint of brown), never cold grey — this is
/// what makes the whole app feel like Headspace/Sephora paper instead of a dashboard.
class LifeNestColors {
  LifeNestColors._();

  // ── Warm ink ramp (text, icons, the master mark) ─────────────────────────
  static const ink900 = Color(0xFF1C1A17); // primary text, master ink
  static const ink800 = Color(0xFF2A2620);
  static const ink700 = Color(0xFF403B34); // strong headings
  static const ink600 = Color(0xFF574F46);
  static const ink500 = Color(0xFF6E665C); // secondary text
  static const ink400 = Color(0xFF8C8378);
  static const ink300 = Color(0xFFA8A095); // tertiary text / placeholders
  static const ink200 = Color(0xFFCDC5B9);
  static const ink100 = Color(0xFFE8E2D8); // hairlines / borders
  static const ink50 = Color(0xFFF4EEE5); // sunken surface

  // ── Warm paper surfaces ──────────────────────────────────────────────────
  static const paper = Color(0xFFFBF8F3); // app background
  static const surface = Color(0xFFFFFFFF); // raised cards
  static const surfaceSunken = Color(0xFFF4EEE5);
  static const overlayScrim = Color(0x991C1A17); // 60% ink — modals

  // ── Ember Gold — the master "house" brand accent ─────────────────────────
  // The lit nest at dusk. Used on the Home hub, splash, master CTAs, the
  // default Spark, and anything not inside a district.
  static const ember = Color(0xFFF5A524);
  static const emberDark = Color(0xFFD98A12); // text-safe on light
  static const emberDeep = Color(0xFFB86F08);
  static const emberSoft = Color(0xFFFFF4DD); // tint surface
  static const emberGlow = Color(0x26F5A524); // 0x26 alpha halo
  static const onEmber = Color(0xFF1C1A17); // ink on gold (gold is light)

  // Master hub hero gradient (sunrise over the nest).
  static const hubGradient = <Color>[
    Color(0xFFFFC24B),
    Color(0xFFF5A524),
    Color(0xFFE07B12),
  ];

  // ── Semantic ─────────────────────────────────────────────────────────────
  static const success = Color(0xFF2E9E5B);
  static const successSoft = Color(0xFFECFAF0);
  static const warning = Color(0xFFF5A524);
  static const warningSoft = Color(0xFFFFF4DD);
  static const danger = Color(0xFFE5484D);
  static const dangerSoft = Color(0xFFFDEDEE);
  static const info = Color(0xFF1E8FA8);
  static const infoSoft = Color(0xFFECF9FB);

  // ── Money (Robinhood discipline — use ONLY on financial figures) ─────────
  static const gain = Color(0xFF16A34A);
  static const loss = Color(0xFFDC2626);
  static const moneyNeutral = ink900;

  // ── Verification / trust (kept stable across the app) ────────────────────
  static const verified = Color(0xFF1A5F7A);
  static const verifiedSoft = Color(0xFFE3F2F7);
}

/// Dark-mode surfaces (Phase 2 — tokens reserved so components can branch now).
class LifeNestColorsDark {
  LifeNestColorsDark._();
  static const paper = Color(0xFF14110E);
  static const surface = Color(0xFF1F1A16);
  static const surfaceSunken = Color(0xFF0E0C0A);
  static const ink900 = Color(0xFFFBF8F3); // text inverts
  static const ink500 = Color(0xFFB7AFA4);
  static const ink100 = Color(0xFF3A342D); // borders
}
