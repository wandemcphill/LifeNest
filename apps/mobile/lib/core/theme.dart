import 'package:flutter/material.dart';

import 'config/lifenest_district_theme.dart';
import '../design/design_tokens.dart';

class LifeNestTheme {
  static ThemeData build() {
    final districtTheme = LifeNestDistrictThemeRegistry.byId('vively');
    final colorScheme =
        ColorScheme.fromSeed(seedColor: LifeNestColors.vivelyPrimary).copyWith(
          primary: LifeNestColors.vivelyPrimary,
          secondary: LifeNestColors.vivelyAccent,
          surface: LifeNestColors.surface,
          onSurface: LifeNestColors.charcoal,
          onSurfaceVariant: LifeNestColors.muted,
          outlineVariant: LifeNestColors.ivory3,
        );

    return ThemeData(
      scaffoldBackgroundColor: LifeNestColors.background,
      useMaterial3: true,
      fontFamily: 'DMSans',
      textTheme: const TextTheme(
        headlineMedium: TextStyle(
          fontFamily: 'Georgia',
          fontSize: 32,
          height: 1.15,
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
