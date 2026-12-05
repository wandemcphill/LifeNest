import 'package:flutter/material.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import 'lifenest_ui_config.dart';

@immutable
class LifeNestDistrictThemeData
    extends ThemeExtension<LifeNestDistrictThemeData> {
  final String token;
  final String id;
  final String label;
  final String routeSegment;
  final String subtitle;
  final String summary;
  final Color primary;
  final Color primaryDark;
  final Color surface;
  final Color surfaceAlt;
  final Color accent;
  final Color glow;
  final List<Color> gradientStops;

  const LifeNestDistrictThemeData({
    required this.token,
    required this.id,
    required this.label,
    required this.routeSegment,
    required this.subtitle,
    required this.summary,
    required this.primary,
    required this.primaryDark,
    required this.surface,
    required this.surfaceAlt,
    required this.accent,
    required this.glow,
    required this.gradientStops,
  });

  static const paper = LifeNestDistrictThemeData(
    token: 'lifenest.neutral',
    id: 'lifenest',
    label: 'LifeNest',
    routeSegment: '',
    subtitle: '',
    summary: '',
    primary: Color(0xFF18181B),
    primaryDark: Color(0xFF18181B),
    surface: Color(0xFFF6F4F0),
    surfaceAlt: Color(0xFFE7E5E4),
    accent: Color(0xFF18181B),
    glow: Color(0x2618181B),
    gradientStops: [
      Color(0xFF18181B),
      Color(0xFF3F3F46),
      Color(0xFF18181B),
    ],
  );

  factory LifeNestDistrictThemeData.fromDistrict(LifeNestDistrict district) {
    return LifeNestDistrictThemeData(
      token: district.token,
      id: district.id,
      label: district.label,
      routeSegment: district.routeSegment,
      subtitle: district.subtitle,
      summary: district.summary,
      primary: Color(district.primaryColorValue),
      primaryDark: Color(district.primaryDarkColorValue),
      surface: Color(district.softColorValue),
      surfaceAlt: Color(district.surfaceAltColorValue),
      accent: Color(district.accentColorValue),
      glow: Color(district.glowColorValue),
      gradientStops: List<Color>.unmodifiable(
        district.gradientColorValues.map(Color.new),
      ),
    );
  }

  static LifeNestDistrictThemeData fromToken(String token) {
    return LifeNestDistrictThemeRegistry.byToken(token);
  }

  static LifeNestDistrictThemeData fromId(String id) {
    return LifeNestDistrictThemeRegistry.byId(id);
  }

  static LifeNestDistrictThemeData of(BuildContext context, {String? token}) {
    final currentTheme = Theme.of(
      context,
    ).extension<LifeNestDistrictThemeData>();
    if (token == null && currentTheme != null) {
      return currentTheme;
    }

    return LifeNestDistrictThemeRegistry.byToken(
      token ?? currentTheme?.token ?? LifeNestUiConfig.defaultDistrictToken,
    );
  }

  @override
  LifeNestDistrictThemeData copyWith({
    String? token,
    String? id,
    String? label,
    String? routeSegment,
    String? subtitle,
    String? summary,
    Color? primary,
    Color? primaryDark,
    Color? surface,
    Color? surfaceAlt,
    Color? accent,
    Color? glow,
    List<Color>? gradientStops,
  }) {
    return LifeNestDistrictThemeData(
      token: token ?? this.token,
      id: id ?? this.id,
      label: label ?? this.label,
      routeSegment: routeSegment ?? this.routeSegment,
      subtitle: subtitle ?? this.subtitle,
      summary: summary ?? this.summary,
      primary: primary ?? this.primary,
      primaryDark: primaryDark ?? this.primaryDark,
      surface: surface ?? this.surface,
      surfaceAlt: surfaceAlt ?? this.surfaceAlt,
      accent: accent ?? this.accent,
      glow: glow ?? this.glow,
      gradientStops: gradientStops ?? this.gradientStops,
    );
  }

  @override
  LifeNestDistrictThemeData lerp(
    ThemeExtension<LifeNestDistrictThemeData>? other,
    double t,
  ) {
    if (other is! LifeNestDistrictThemeData) {
      return this;
    }

    return LifeNestDistrictThemeData(
      token: t < 0.5 ? token : other.token,
      id: t < 0.5 ? id : other.id,
      label: t < 0.5 ? label : other.label,
      routeSegment: t < 0.5 ? routeSegment : other.routeSegment,
      subtitle: t < 0.5 ? subtitle : other.subtitle,
      summary: t < 0.5 ? summary : other.summary,
      primary: Color.lerp(primary, other.primary, t)!,
      primaryDark: Color.lerp(primaryDark, other.primaryDark, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceAlt: Color.lerp(surfaceAlt, other.surfaceAlt, t)!,
      accent: Color.lerp(accent, other.accent, t)!,
      glow: Color.lerp(glow, other.glow, t)!,
      gradientStops: _lerpGradientStops(gradientStops, other.gradientStops, t),
    );
  }

  static List<Color> _lerpGradientStops(
    List<Color> begin,
    List<Color> end,
    double t,
  ) {
    final length = begin.length < end.length ? begin.length : end.length;
    return List<Color>.unmodifiable(
      List<Color>.generate(
        length,
        (index) => Color.lerp(begin[index], end[index], t)!,
      ),
    );
  }
}

class LifeNestDistrictThemeRegistry {
  static final byTokenMap =
      Map<String, LifeNestDistrictThemeData>.unmodifiable({
        for (final district in DistrictRegistry.districts)
          district.token: LifeNestDistrictThemeData.fromDistrict(district),
      });

  static final byIdMap = Map<String, LifeNestDistrictThemeData>.unmodifiable({
    for (final theme in byTokenMap.values) theme.id: theme,
  });

  const LifeNestDistrictThemeRegistry._();

  static LifeNestDistrictThemeData byToken(String token) {
    return byTokenMap[token] ??
        byTokenMap[LifeNestUiConfig.defaultDistrictToken]!;
  }

  static LifeNestDistrictThemeData byId(String id) {
    return byIdMap[id] ?? byIdMap[LifeNestUiConfig.defaultDistrictId]!;
  }
}

extension LifeNestDistrictThemeContext on BuildContext {
  LifeNestDistrictThemeData get lifeNestDistrictTheme {
    return LifeNestDistrictThemeData.of(this);
  }

  LifeNestDistrictThemeData lifeNestDistrictThemeFor(String token) {
    return LifeNestDistrictThemeData.of(this, token: token);
  }
}
