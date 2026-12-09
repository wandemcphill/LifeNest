import 'package:flutter/material.dart';

import 'config/lifenest_district_theme.dart';
import '../design/design_tokens.dart';

class LifeNestTheme {
  static ThemeData build() {
    final districtTheme = LifeNestDistrictThemeData.paper;
    final colorScheme =
        ColorScheme.fromSeed(
          seedColor: LifeNestColors.brandPrimary,
          brightness: Brightness.light,
        ).copyWith(
          primary: LifeNestColors.brandPrimary,
          onPrimary: Colors.white,
          secondary: LifeNestColors.brandPrimarySoft,
          surface: LifeNestColors.surface,
          onSurface: LifeNestColors.charcoal,
          onSurfaceVariant: LifeNestColors.muted,
          outline: LifeNestColors.borderStrong,
          outlineVariant: LifeNestColors.borderSubtle,
          error: LifeNestColors.statusDanger,
        );

    return ThemeData(
      scaffoldBackgroundColor: LifeNestColors.background,
      useMaterial3: true,
      textTheme: const TextTheme(
        headlineMedium: TextStyle(
          fontFamily: 'Georgia',
          fontSize: 30,
          height: 1.15,
          letterSpacing: -0.4,
          fontWeight: FontWeight.w700,
          color: LifeNestColors.charcoal,
        ),
        titleLarge: TextStyle(
          fontWeight: FontWeight.w700,
          letterSpacing: -0.2,
          color: LifeNestColors.charcoal,
        ),
        titleMedium: TextStyle(
          fontWeight: FontWeight.w700,
          color: LifeNestColors.charcoal,
        ),
      ),
      colorScheme: colorScheme,
      appBarTheme: const AppBarTheme(
        backgroundColor: LifeNestColors.background,
        foregroundColor: LifeNestColors.charcoal,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: LifeNestColors.borderSubtle),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 12,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: LifeNestColors.borderStrong),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: LifeNestColors.borderStrong),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(
            color: LifeNestColors.brandPrimary,
            width: 1.6,
          ),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: LifeNestColors.borderSubtle,
        thickness: 1,
        space: 1,
      ),
      navigationRailTheme: const NavigationRailThemeData(
        backgroundColor: LifeNestColors.rail,
        indicatorColor: LifeNestColors.railActive,
        selectedIconTheme: IconThemeData(color: Colors.white),
        unselectedIconTheme: IconThemeData(color: LifeNestColors.railTextMuted),
        selectedLabelTextStyle: TextStyle(
          color: Colors.white,
          fontWeight: FontWeight.w700,
          fontSize: 12,
        ),
        unselectedLabelTextStyle: TextStyle(
          color: LifeNestColors.railTextMuted,
          fontWeight: FontWeight.w500,
          fontSize: 12,
        ),
      ),
      extensions: <ThemeExtension<dynamic>>[districtTheme],
    );
  }
}
