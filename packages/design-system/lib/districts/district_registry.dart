// LIFENEST DISTRICT REGISTRY — 2026 brand refresh.
//
// Each district is one "lane" of the super-app. The app is editorial-neutral by
// default (see lifenest_color_tokens.dart) and FLOODS with the active lane's
// colour when entered. Palette pulled up to reference-grade confidence:
//   Vively      → Airbnb Rausch coral-pink
//   ThriveMen   → Robinhood-confident cobalt (electric mint secondary)
//   NextGen     → Duolingo-playful electric violet
//   MedSphere   → clinical cyan-teal (dialled back ~15% for trust/legibility)
//   HerbalNest  → living forest green
//   FitCircle   → vivid red-leaning tangerine
//
// Field meanings:
//   primary           main brand colour (buttons, active states, accents)
//   primaryDark       text-safe / pressed / gradient anchor
//   onPrimary         text + icon colour placed ON primary (always passes AA here)
//   soft              lightest tint — section backgrounds, chips at rest
//   surfaceAlt        slightly deeper tint — selected chips, callouts
//   accent            mid tint — illustrative fills, secondary badges
//   secondaryAccent   sharp complementary pop — sparkle rays, progress highlights
//   glow              0x26-alpha primary — shadows/halos on lane surfaces
//   gradient[3]       [light, mid, deep] — hero headers, the District Flood sweep

class LifeNestDistrictToken {
  static const vively = 'lifenest.district.vively';
  static const thriveMen = 'lifenest.district.thrivemen';
  static const nextGen = 'lifenest.district.nextgen';
  static const medSphere = 'lifenest.district.medsphere';
  static const herbalNest = 'lifenest.district.herbalnest';
  static const fitCircle = 'lifenest.district.fitcircle';

  static const all = <String>[
    vively,
    thriveMen,
    nextGen,
    medSphere,
    herbalNest,
    fitCircle,
  ];
}

class LifeNestDistrict {
  final String token;
  final String id;
  final String label;
  final String routeSegment;
  final String subtitle;
  final int primaryColorValue;
  final int primaryDarkColorValue;
  final int onPrimaryColorValue;
  final int softColorValue;
  final int surfaceAltColorValue;
  final int accentColorValue;
  final int secondaryAccentColorValue;
  final int glowColorValue;
  final List<int> gradientColorValues;
  final String summary;

  const LifeNestDistrict({
    required this.token,
    required this.id,
    required this.label,
    required this.routeSegment,
    required this.subtitle,
    required this.primaryColorValue,
    required this.primaryDarkColorValue,
    required this.onPrimaryColorValue,
    required this.softColorValue,
    required this.surfaceAltColorValue,
    required this.accentColorValue,
    required this.secondaryAccentColorValue,
    required this.glowColorValue,
    required this.gradientColorValues,
    required this.summary,
  });
}

class DistrictRegistry {
  static const vively = LifeNestDistrict(
    token: LifeNestDistrictToken.vively,
    id: 'vively',
    label: 'Vively',
    routeSegment: 'vively',
    subtitle: 'Women\'s Wellness',
    primaryColorValue: 0xFFF65C7E,
    primaryDarkColorValue: 0xFFD63E63,
    onPrimaryColorValue: 0xFFFFFFFF,
    softColorValue: 0xFFFFF0F3,
    surfaceAltColorValue: 0xFFFFE0E8,
    accentColorValue: 0xFFFFA8BE,
    secondaryAccentColorValue: 0xFFFFC24B,
    glowColorValue: 0x26F65C7E,
    gradientColorValues: [0xFFFF8FA8, 0xFFFB6486, 0xFFE0436A],
    summary: 'Women\'s wellness, community, and guided care.',
  );

  static const thriveMen = LifeNestDistrict(
    token: LifeNestDistrictToken.thriveMen,
    id: 'thrivemen',
    label: 'ThriveMen',
    routeSegment: 'thrivemen',
    subtitle: 'Men\'s Wellness',
    primaryColorValue: 0xFF2D5BFF,
    primaryDarkColorValue: 0xFF1E3FCC,
    onPrimaryColorValue: 0xFFFFFFFF,
    softColorValue: 0xFFEEF2FF,
    surfaceAltColorValue: 0xFFDCE4FF,
    accentColorValue: 0xFF8AA5FF,
    secondaryAccentColorValue: 0xFF36E0B0,
    glowColorValue: 0x262D5BFF,
    gradientColorValues: [0xFF5B7BFF, 0xFF2D5BFF, 0xFF1B3FD6],
    summary: 'Men\'s wellness, strength, and preventive health.',
  );

  static const nextGen = LifeNestDistrict(
    token: LifeNestDistrictToken.nextGen,
    id: 'nextgen',
    label: 'NextGen',
    routeSegment: 'nextgen',
    subtitle: 'Teen Wellness',
    primaryColorValue: 0xFF8B5CF6,
    primaryDarkColorValue: 0xFF7037E0,
    onPrimaryColorValue: 0xFFFFFFFF,
    softColorValue: 0xFFF5F0FF,
    surfaceAltColorValue: 0xFFE9DEFF,
    accentColorValue: 0xFFC4A8FF,
    secondaryAccentColorValue: 0xFFFF7AC6,
    glowColorValue: 0x268B5CF6,
    gradientColorValues: [0xFFA78BFA, 0xFF8B5CF6, 0xFF7338E8],
    summary: 'Teen and adolescent wellness with expert-guided support.',
  );

  static const medSphere = LifeNestDistrict(
    token: LifeNestDistrictToken.medSphere,
    id: 'medsphere',
    label: 'MedSphere',
    routeSegment: 'medsphere',
    subtitle: 'Healthcare Professionals',
    // Intentionally calmer/cooler than the social lanes — clinical trust > pop.
    primaryColorValue: 0xFF1E8FA8,
    primaryDarkColorValue: 0xFF15707F,
    onPrimaryColorValue: 0xFFFFFFFF,
    softColorValue: 0xFFECF9FB,
    surfaceAltColorValue: 0xFFD2EFF4,
    accentColorValue: 0xFF7FCEDD,
    secondaryAccentColorValue: 0xFF5BD6A6,
    glowColorValue: 0x261E8FA8,
    gradientColorValues: [0xFF4FB3C7, 0xFF2693AB, 0xFF16768A],
    summary: 'Healthcare professionals, clinical tools, and peer consults.',
  );

  static const herbalNest = LifeNestDistrict(
    token: LifeNestDistrictToken.herbalNest,
    id: 'herbalnest',
    label: 'HerbalNest',
    routeSegment: 'herbalnest',
    subtitle: 'Traditional Medicine',
    primaryColorValue: 0xFF2E9E5B,
    primaryDarkColorValue: 0xFF1F7D44,
    onPrimaryColorValue: 0xFFFFFFFF,
    softColorValue: 0xFFECFAF0,
    surfaceAltColorValue: 0xFFD2F2DC,
    accentColorValue: 0xFF86D6A2,
    secondaryAccentColorValue: 0xFFE0B23C,
    glowColorValue: 0x262E9E5B,
    gradientColorValues: [0xFF5CC47E, 0xFF36A862, 0xFF1F8347],
    summary:
        'Traditional medicine, herbalist consultations, and verified remedies.',
  );

  static const fitCircle = LifeNestDistrict(
    token: LifeNestDistrictToken.fitCircle,
    id: 'fitcircle',
    label: 'FitCircle',
    routeSegment: 'fitcircle',
    subtitle: 'Fitness & Wellness',
    primaryColorValue: 0xFFFF5A2C,
    primaryDarkColorValue: 0xFFE03E15,
    onPrimaryColorValue: 0xFFFFFFFF,
    softColorValue: 0xFFFFF1EC,
    surfaceAltColorValue: 0xFFFFDDD0,
    accentColorValue: 0xFFFFA585,
    secondaryAccentColorValue: 0xFFFFD23C,
    glowColorValue: 0x26FF5A2C,
    gradientColorValues: [0xFFFF8A5C, 0xFFFF5A2C, 0xFFE63E12],
    summary: 'Fitness, coaching, challenges, and whole-body wellness.',
  );

  static const districts = <LifeNestDistrict>[
    vively,
    thriveMen,
    nextGen,
    medSphere,
    herbalNest,
    fitCircle,
  ];

  static const districtNames = <String>[
    'Vively',
    'ThriveMen',
    'NextGen',
    'MedSphere',
    'HerbalNest',
    'FitCircle',
  ];

  static LifeNestDistrict byToken(String token) {
    for (final district in districts) {
      if (district.token == token) {
        return district;
      }
    }
    return vively;
  }

  static LifeNestDistrict byId(String id) {
    for (final district in districts) {
      if (district.id == id) {
        return district;
      }
    }
    return vively;
  }
}
