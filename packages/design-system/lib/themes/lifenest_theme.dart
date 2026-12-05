import 'package:flutter/material.dart';
import '../tokens/lifenest_colors.dart';

class LifeNestTheme {
  static ThemeData light() {
    return ThemeData(
      scaffoldBackgroundColor: LifeNestColors.pageBackground,
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: LifeNestColors.vivelyPrimary,
        surface: Colors.white,
      ),
      fontFamily: 'DMSans',
      textTheme: const TextTheme(
        headlineMedium: TextStyle(
          fontFamily: 'Georgia',
          fontWeight: FontWeight.w700,
          color: LifeNestColors.charcoal,
        ),
      ),
    );
  }
}
