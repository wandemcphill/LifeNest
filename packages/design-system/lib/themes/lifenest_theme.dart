import 'package:flutter/material.dart';
import '../tokens/lifenest_colors.dart';

class LifeNestTheme {
  static ThemeData light() {
    final colorScheme = ColorScheme.fromSeed(
      seedColor: LifeNestColors.brandPrimary,
      brightness: Brightness.light,
    ).copyWith(
      primary: LifeNestColors.brandPrimary,
      onPrimary: Colors.white,
      secondary: LifeNestColors.brandPrimarySoft,
      surface: Colors.white,
      onSurface: LifeNestColors.charcoal,
      onSurfaceVariant: LifeNestColors.muted,
      outline: LifeNestColors.borderStrong,
      outlineVariant: LifeNestColors.borderSubtle,
      error: LifeNestColors.statusDanger,
    );

    return ThemeData(
      scaffoldBackgroundColor: LifeNestColors.pageBackground,
      useMaterial3: true,
      colorScheme: colorScheme,
      textTheme: const TextTheme(
        headlineMedium: TextStyle(
          fontFamily: 'Georgia',
          fontWeight: FontWeight.w700,
          letterSpacing: -0.4,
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
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: LifeNestColors.borderSubtle),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: LifeNestColors.borderSubtle,
        thickness: 1,
        space: 1,
      ),
    );
  }
}
