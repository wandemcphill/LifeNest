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
  final int softColorValue;
  final int surfaceAltColorValue;
  final int accentColorValue;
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
    required this.softColorValue,
    required this.surfaceAltColorValue,
    required this.accentColorValue,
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
    primaryColorValue: 0xFFC96A8E,
    primaryDarkColorValue: 0xFFA84E73,
    softColorValue: 0xFFFFF0F5,
    surfaceAltColorValue: 0xFFFFE4EE,
    accentColorValue: 0xFFF5B8D0,
    glowColorValue: 0x26C96A8E,
    gradientColorValues: [0xFFF8B4C8, 0xFFE891B0, 0xFFC96A8E],
    summary: 'Women\'s wellness, community, and guided care.',
  );

  static const thriveMen = LifeNestDistrict(
    token: LifeNestDistrictToken.thriveMen,
    id: 'thrivemen',
    label: 'ThriveMen',
    routeSegment: 'thrivemen',
    subtitle: 'Men\'s Wellness',
    primaryColorValue: 0xFF1E6B9E,
    primaryDarkColorValue: 0xFF145483,
    softColorValue: 0xFFEFF7FF,
    surfaceAltColorValue: 0xFFDBEEFF,
    accentColorValue: 0xFF7EC8F0,
    glowColorValue: 0x261E6B9E,
    gradientColorValues: [0xFF5BA8D9, 0xFF2D7DB8, 0xFF1E5A8A],
    summary: 'Men\'s wellness, strength, and preventive health.',
  );

  static const nextGen = LifeNestDistrict(
    token: LifeNestDistrictToken.nextGen,
    id: 'nextgen',
    label: 'NextGen',
    routeSegment: 'nextgen',
    subtitle: 'Teen Wellness',
    primaryColorValue: 0xFF7B5EA7,
    primaryDarkColorValue: 0xFF63498E,
    softColorValue: 0xFFF5F0FF,
    surfaceAltColorValue: 0xFFEAE0FF,
    accentColorValue: 0xFFB8A0E0,
    glowColorValue: 0x267B5EA7,
    gradientColorValues: [0xFFA990D8, 0xFF8C6EC4, 0xFF6B4FA5],
    summary: 'Teen and adolescent wellness with expert-guided support.',
  );

  static const medSphere = LifeNestDistrict(
    token: LifeNestDistrictToken.medSphere,
    id: 'medsphere',
    label: 'MedSphere',
    routeSegment: 'medsphere',
    subtitle: 'Healthcare Professionals',
    primaryColorValue: 0xFF1A5F7A,
    primaryDarkColorValue: 0xFF124A62,
    softColorValue: 0xFFEBF8FF,
    surfaceAltColorValue: 0xFFD0EFFC,
    accentColorValue: 0xFF6FC3E0,
    glowColorValue: 0x261A5F7A,
    gradientColorValues: [0xFF4FA8CC, 0xFF2A87AB, 0xFF1A6580],
    summary: 'Healthcare professionals, clinical tools, and peer consults.',
  );

  static const herbalNest = LifeNestDistrict(
    token: LifeNestDistrictToken.herbalNest,
    id: 'herbalnest',
    label: 'HerbalNest',
    routeSegment: 'herbalnest',
    subtitle: 'Traditional Medicine',
    primaryColorValue: 0xFF3D7A5C,
    primaryDarkColorValue: 0xFF2E6349,
    softColorValue: 0xFFF0FFF7,
    surfaceAltColorValue: 0xFFDAFAED,
    accentColorValue: 0xFF88C9A8,
    glowColorValue: 0x263D7A5C,
    gradientColorValues: [0xFF68B890, 0xFF489A72, 0xFF2F7A55],
    summary:
        'Traditional medicine, herbalist consultations, and verified remedies.',
  );

  static const fitCircle = LifeNestDistrict(
    token: LifeNestDistrictToken.fitCircle,
    id: 'fitcircle',
    label: 'FitCircle',
    routeSegment: 'fitcircle',
    subtitle: 'Fitness & Wellness',
    primaryColorValue: 0xFFC4622D,
    primaryDarkColorValue: 0xFFA34E21,
    softColorValue: 0xFFFFF5EF,
    surfaceAltColorValue: 0xFFFFE6D5,
    accentColorValue: 0xFFF0A87A,
    glowColorValue: 0x26C4622D,
    gradientColorValues: [0xFFE8906A, 0xFFD06C40, 0xFFB85428],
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
