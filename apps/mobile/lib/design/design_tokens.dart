import 'package:flutter/material.dart';

class LifeNestColors {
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

  static const background = Color(0xFFF6F6F2);
  static const warm = Color(0xFFFFF5EF);
  static const calm = Color(0xFFF0FAF5);
  static const surface = Colors.white;
  static const rail = Color(0xFF0F291E);
  static const railHover = Color(0x14FFFFFF);
  static const railActive = Color(0x24FFFFFF);
  static const railText = Color(0xE6FFFFFF);
  static const railTextMuted = Color(0x8CFFFFFF);

  static const vivelyPrimary = Color(0xFFC96A8E);
  static const vivelyPrimaryDark = Color(0xFFA84E73);
  static const vivelySurface = Color(0xFFFFF0F5);
  static const vivelySurface2 = Color(0xFFFFE4EE);
  static const vivelyAccent = Color(0xFFF5B8D0);
  static const vivelyGlow = Color(0x26C96A8E);

  static const thriveMenPrimary = Color(0xFF1E6B9E);
  static const thriveMenPrimaryDark = Color(0xFF145483);
  static const thriveMenSurface = Color(0xFFEFF7FF);
  static const thriveMenSurface2 = Color(0xFFDBEEFF);
  static const thriveMenAccent = Color(0xFF7EC8F0);
  static const thriveMenGlow = Color(0x261E6B9E);

  static const nextGenPrimary = Color(0xFF7B5EA7);
  static const nextGenPrimaryDark = Color(0xFF63498E);
  static const nextGenSurface = Color(0xFFF5F0FF);
  static const nextGenSurface2 = Color(0xFFEAE0FF);
  static const nextGenAccent = Color(0xFFB8A0E0);
  static const nextGenGlow = Color(0x267B5EA7);

  static const medSpherePrimary = Color(0xFF1A5F7A);
  static const medSpherePrimaryDark = Color(0xFF124A62);
  static const medSphereSurface = Color(0xFFEBF8FF);
  static const medSphereSurface2 = Color(0xFFD0EFFC);
  static const medSphereAccent = Color(0xFF6FC3E0);
  static const medSphereGlow = Color(0x261A5F7A);

  static const herbalNestPrimary = Color(0xFF3D7A5C);
  static const herbalNestPrimaryDark = Color(0xFF2E6349);
  static const herbalNestSurface = Color(0xFFF0FFF7);
  static const herbalNestSurface2 = Color(0xFFDAFAED);
  static const herbalNestAccent = Color(0xFF88C9A8);
  static const herbalNestGlow = Color(0x263D7A5C);

  static const fitCirclePrimary = Color(0xFFC4622D);
  static const fitCirclePrimaryDark = Color(0xFFA34E21);
  static const fitCircleSurface = Color(0xFFFFF5EF);
  static const fitCircleSurface2 = Color(0xFFFFE6D5);
  static const fitCircleAccent = Color(0xFFF0A87A);
  static const fitCircleGlow = Color(0x26C4622D);
}

class LifeNestRadius {
  static const sm = 6.0;
  static const md = 10.0;
  static const lg = 16.0;
  static const xl = 20.0;
  static const xxl = 28.0;
  static const pill = 999.0;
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
    primary: LifeNestColors.nextGenPrimary,
    primaryDark: LifeNestColors.nextGenPrimaryDark,
    surface: LifeNestColors.nextGenSurface,
    surfaceAlt: LifeNestColors.nextGenSurface2,
    accent: LifeNestColors.nextGenAccent,
    glow: LifeNestColors.nextGenGlow,
    gradientStops: [Color(0xFFA990D8), Color(0xFF8C6EC4), Color(0xFF6B4FA5)],
  );

  static const medSphere = LifeNestDistrictPalette(
    id: 'medsphere',
    primary: LifeNestColors.medSpherePrimary,
    primaryDark: LifeNestColors.medSpherePrimaryDark,
    surface: LifeNestColors.medSphereSurface,
    surfaceAlt: LifeNestColors.medSphereSurface2,
    accent: LifeNestColors.medSphereAccent,
    glow: LifeNestColors.medSphereGlow,
    gradientStops: [Color(0xFF4FA8CC), Color(0xFF2A87AB), Color(0xFF1A6580)],
  );

  static const herbalNest = LifeNestDistrictPalette(
    id: 'herbalnest',
    primary: LifeNestColors.herbalNestPrimary,
    primaryDark: LifeNestColors.herbalNestPrimaryDark,
    surface: LifeNestColors.herbalNestSurface,
    surfaceAlt: LifeNestColors.herbalNestSurface2,
    accent: LifeNestColors.herbalNestAccent,
    glow: LifeNestColors.herbalNestGlow,
    gradientStops: [Color(0xFF68B890), Color(0xFF489A72), Color(0xFF2F7A55)],
  );

  static const fitCircle = LifeNestDistrictPalette(
    id: 'fitcircle',
    primary: LifeNestColors.fitCirclePrimary,
    primaryDark: LifeNestColors.fitCirclePrimaryDark,
    surface: LifeNestColors.fitCircleSurface,
    surfaceAlt: LifeNestColors.fitCircleSurface2,
    accent: LifeNestColors.fitCircleAccent,
    glow: LifeNestColors.fitCircleGlow,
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

class LifeNestElevation {
  static const sm = <BoxShadow>[
    BoxShadow(color: Color(0x0F000000), blurRadius: 3, offset: Offset(0, 1)),
    BoxShadow(color: Color(0x0A000000), blurRadius: 2, offset: Offset(0, 1)),
  ];

  static const md = <BoxShadow>[
    BoxShadow(color: Color(0x14000000), blurRadius: 12, offset: Offset(0, 4)),
    BoxShadow(color: Color(0x0A000000), blurRadius: 4, offset: Offset(0, 2)),
  ];

  static const lg = <BoxShadow>[
    BoxShadow(color: Color(0x1A000000), blurRadius: 24, offset: Offset(0, 8)),
    BoxShadow(color: Color(0x0D000000), blurRadius: 8, offset: Offset(0, 4)),
  ];

  static const xl = <BoxShadow>[
    BoxShadow(color: Color(0x1F000000), blurRadius: 40, offset: Offset(0, 16)),
    BoxShadow(color: Color(0x0F000000), blurRadius: 16, offset: Offset(0, 8)),
  ];
}

class LifeNestMotion {
  static const fast = Duration(milliseconds: 140);
  static const normal = Duration(milliseconds: 260);
  static const slow = Duration(milliseconds: 420);
  static const district = Duration(milliseconds: 600);

  static const easeOut = Cubic(0.16, 1, 0.3, 1);
  static const easeInOut = Cubic(0.45, 0, 0.55, 1);
  static const easeSpring = Cubic(0.34, 1.56, 0.64, 1);
}

class LifeNestNavigationTokens {
  static const railWidth = 64.0;
  static const railExpandedWidth = 240.0;
  static const topBarHeight = 56.0;
  static const desktopBreakpoint = 720.0;
}
