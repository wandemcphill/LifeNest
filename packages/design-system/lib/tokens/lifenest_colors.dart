import 'package:flutter/material.dart';

class LifeNestColors {
  // Core LifeNest Clinical-Care Brand Tokens
  static const brandPrimary = Color(0xFF0F3D2E);
  static const brandPrimaryDark = Color(0xFF0A2B20);
  static const brandPrimarySoft = Color(0xFF185A43);
  static const brandSurface = Color(0xFFEBF4F0);
  static const brandSurfaceMuted = Color(0xFFF3F8F5);
  static const borderSubtle = Color(0xFFE3E6E0);
  static const borderStrong = Color(0xFFCDD4CC);

  static const statusSuccess = Color(0xFF157A4B);
  static const statusWarning = Color(0xFFB45309);
  static const statusDanger = Color(0xFFB42318);
  static const statusInfo = Color(0xFF165D78);

  static const ivory = Color(0xFFFAF9F6);
  static const ivory2 = Color(0xFFF3F4F0);
  static const ivory3 = Color(0xFFE3E6E0);
  static const charcoal = Color(0xFF121C17);
  static const charcoal2 = Color(0xFF2F3E36);
  static const charcoal3 = Color(0xFF47574E);
  static const muted = Color(0xFF63736A);
  static const muted2 = Color(0xFF93A199);
  static const pageBackground = Color(0xFFF6F6F2);
  static const railBackground = Color(0xFF0F291E);
  static const railText = Color(0xE6FFFFFF);
  static const railTextMuted = Color(0x8CFFFFFF);

  static const cream = ivory;
  static const creamSoft = ivory2;
  static const ink = charcoal;

  // Vively
  static const vivelyPrimary = Color(0xFFC96A8E);
  static const vivelyPrimaryDark = Color(0xFFA84E73);
  static const vivelySurface = Color(0xFFFFF0F5);
  static const vivelySurface2 = Color(0xFFFFE4EE);
  static const vivelyAccent = Color(0xFFF5B8D0);
  static const vivelyGlow = Color(0x26C96A8E);
  static const vivelySoft = vivelySurface;

  // ThriveMen
  static const thriveMenPrimary = Color(0xFF1E6B9E);
  static const thriveMenPrimaryDark = Color(0xFF145483);
  static const thriveMenSurface = Color(0xFFEFF7FF);
  static const thriveMenSurface2 = Color(0xFFDBEEFF);
  static const thriveMenAccent = Color(0xFF7EC8F0);
  static const thriveMenGlow = Color(0x261E6B9E);
  static const thriveMenSoft = thriveMenSurface;

  // NextGen
  static const nextPrimary = Color(0xFF7B5EA7);
  static const nextPrimaryDark = Color(0xFF63498E);
  static const nextSurface = Color(0xFFF5F0FF);
  static const nextSurface2 = Color(0xFFEAE0FF);
  static const nextAccent = Color(0xFFB8A0E0);
  static const nextGlow = Color(0x267B5EA7);
  static const nextSoft = nextSurface;

  // MedSphere
  static const medPrimary = Color(0xFF1A5F7A);
  static const medPrimaryDark = Color(0xFF124A62);
  static const medSurface = Color(0xFFEBF8FF);
  static const medSurface2 = Color(0xFFD0EFFC);
  static const medAccent = Color(0xFF6FC3E0);
  static const medGlow = Color(0x261A5F7A);
  static const medSoft = medSurface;

  // HerbalNest
  static const herbalPrimary = Color(0xFF3D7A5C);
  static const herbalPrimaryDark = Color(0xFF2E6349);
  static const herbalSurface = Color(0xFFF0FFF7);
  static const herbalSurface2 = Color(0xFFDAFAED);
  static const herbalAccent = Color(0xFF88C9A8);
  static const herbalGlow = Color(0x263D7A5C);
  static const herbalSoft = herbalSurface;

  // FitCircle
  static const fitPrimary = Color(0xFFC4622D);
  static const fitPrimaryDark = Color(0xFFA34E21);
  static const fitSurface = Color(0xFFFFF5EF);
  static const fitSurface2 = Color(0xFFFFE6D5);
  static const fitAccent = Color(0xFFF0A87A);
  static const fitGlow = Color(0x26C4622D);
  static const fitSoft = fitSurface;
}

class LifeNestDistrictPalette {
  final String id;
  final Color primary;
  final Color primaryDark;
  final Color surface;
  final Color surfaceAlt;
  final Color accent;
  final Color glow;
  final List<Color> gradientStops;

  const LifeNestDistrictPalette({
    required this.id,
    required this.primary,
    required this.primaryDark,
    required this.surface,
    required this.surfaceAlt,
    required this.accent,
    required this.glow,
    required this.gradientStops,
  });
}

class LifeNestDistrictPalettes {
  static const vively = LifeNestDistrictPalette(
    id: 'vively',
    primary: LifeNestColors.vivelyPrimary,
    primaryDark: LifeNestColors.vivelyPrimaryDark,
    surface: LifeNestColors.vivelySurface,
    surfaceAlt: LifeNestColors.vivelySurface2,
    accent: LifeNestColors.vivelyAccent,
    glow: LifeNestColors.vivelyGlow,
    gradientStops: [
      Color(0xFFF8B4C8),
      Color(0xFFE891B0),
      LifeNestColors.vivelyPrimary,
    ],
  );

  static const thriveMen = LifeNestDistrictPalette(
    id: 'thrivemen',
    primary: LifeNestColors.thriveMenPrimary,
    primaryDark: LifeNestColors.thriveMenPrimaryDark,
    surface: LifeNestColors.thriveMenSurface,
    surfaceAlt: LifeNestColors.thriveMenSurface2,
    accent: LifeNestColors.thriveMenAccent,
    glow: LifeNestColors.thriveMenGlow,
    gradientStops: [Color(0xFF5BA8D9), Color(0xFF2D7DB8), Color(0xFF1E5A8A)],
  );

  static const nextGen = LifeNestDistrictPalette(
    id: 'nextgen',
    primary: LifeNestColors.nextPrimary,
    primaryDark: LifeNestColors.nextPrimaryDark,
    surface: LifeNestColors.nextSurface,
    surfaceAlt: LifeNestColors.nextSurface2,
    accent: LifeNestColors.nextAccent,
    glow: LifeNestColors.nextGlow,
    gradientStops: [Color(0xFFA990D8), Color(0xFF8C6EC4), Color(0xFF6B4FA5)],
  );

  static const medSphere = LifeNestDistrictPalette(
    id: 'medsphere',
    primary: LifeNestColors.medPrimary,
    primaryDark: LifeNestColors.medPrimaryDark,
    surface: LifeNestColors.medSurface,
    surfaceAlt: LifeNestColors.medSurface2,
    accent: LifeNestColors.medAccent,
    glow: LifeNestColors.medGlow,
    gradientStops: [Color(0xFF4FA8CC), Color(0xFF2A87AB), Color(0xFF1A6580)],
  );

  static const herbalNest = LifeNestDistrictPalette(
    id: 'herbalnest',
    primary: LifeNestColors.herbalPrimary,
    primaryDark: LifeNestColors.herbalPrimaryDark,
    surface: LifeNestColors.herbalSurface,
    surfaceAlt: LifeNestColors.herbalSurface2,
    accent: LifeNestColors.herbalAccent,
    glow: LifeNestColors.herbalGlow,
    gradientStops: [Color(0xFF68B890), Color(0xFF489A72), Color(0xFF2F7A55)],
  );

  static const fitCircle = LifeNestDistrictPalette(
    id: 'fitcircle',
    primary: LifeNestColors.fitPrimary,
    primaryDark: LifeNestColors.fitPrimaryDark,
    surface: LifeNestColors.fitSurface,
    surfaceAlt: LifeNestColors.fitSurface2,
    accent: LifeNestColors.fitAccent,
    glow: LifeNestColors.fitGlow,
    gradientStops: [Color(0xFFE8906A), Color(0xFFD06C40), Color(0xFFB85428)],
  );

  static const all = <LifeNestDistrictPalette>[
    vively,
    thriveMen,
    nextGen,
    medSphere,
    herbalNest,
    fitCircle,
  ];
}
