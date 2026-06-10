import 'package:flutter/material.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_typography_tokens.dart';
import 'package:lifenest_design_system/tokens/lifenest_spacing_tokens.dart';

import 'config/lifenest_district_theme.dart';

class LifeNestTheme {
  static ThemeData light() {
    final colorScheme = ColorScheme(
      brightness: Brightness.light,
      primary: LifeNestColors.ember,
      onPrimary: LifeNestColors.onEmber,
      secondary: LifeNestColors.ink500,
      onSecondary: LifeNestColors.surface,
      tertiary: LifeNestColors.verified,
      onTertiary: Colors.white,
      error: LifeNestColors.danger,
      onError: Colors.white,
      surface: LifeNestColors.surface,
      onSurface: LifeNestColors.ink900,
      outline: LifeNestColors.ink100,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: LifeNestColors.paper,
      canvasColor: LifeNestColors.surface,
      cardColor: LifeNestColors.surface,
      textTheme: TextTheme(
        displayLarge: LifeNestType.displayXL,
        displayMedium: LifeNestType.displayL,
        headlineSmall: LifeNestType.h1,
        titleLarge: LifeNestType.h2,
        titleMedium: LifeNestType.h3,
        bodyLarge: LifeNestType.bodyL,
        bodyMedium: LifeNestType.bodyM,
        labelLarge: LifeNestType.label,
        labelSmall: LifeNestType.caption,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: LifeNestColors.ember,
          foregroundColor: LifeNestColors.onEmber,
          minimumSize: const Size.fromHeight(LifeNestSpace.x5),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(LifeNestRadius.md),
          ),
        ),
      ),
      cardTheme: CardThemeData(
        color: LifeNestColors.surface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(LifeNestRadius.lg),
          side: const BorderSide(color: LifeNestColors.ink100, width: 0.5),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: LifeNestColors.paper,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(LifeNestRadius.md),
          borderSide:
              const BorderSide(color: LifeNestColors.ink100, width: 0.5),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(LifeNestRadius.md),
          borderSide:
              const BorderSide(color: LifeNestColors.ink100, width: 0.5),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: LifeNestSpace.md,
          vertical: LifeNestSpace.sm,
        ),
      ),
      extensions: [_hubThemeExtension()],
    );
  }

  static LifeNestDistrictThemeData _hubThemeExtension() {
    return LifeNestDistrictThemeData(
      token: 'hub',
      id: 'hub',
      label: 'Home',
      routeSegment: 'home',
      subtitle: 'The nest',
      summary: 'Central hub',
      primary: LifeNestColors.ember,
      primaryDark: LifeNestColors.emberDark,
      onPrimary: LifeNestColors.onEmber,
      surface: LifeNestColors.emberSoft,
      surfaceAlt: LifeNestColors.paper,
      accent: LifeNestColors.ink500,
      secondaryAccent: LifeNestColors.verified,
      glow: LifeNestColors.emberGlow,
      gradientStops: LifeNestColors.hubGradient,
    );
  }
}
