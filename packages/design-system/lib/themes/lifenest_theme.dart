import 'package:flutter/material.dart';
import '../tokens/lifenest_colors.dart';

class LifeNestTheme {
  static ThemeData light() {
    return ThemeData(
      scaffoldBackgroundColor: LifeNestColors.cream,
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: LifeNestColors.vivelyPrimary,
      ),
      fontFamily: 'DMSans',
    );
  }
}
