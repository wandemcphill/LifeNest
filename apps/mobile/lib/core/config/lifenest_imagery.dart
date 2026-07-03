/// Curated, license-free imagery (Unsplash) used across LifeNest surfaces.
///
/// These are remote URLs for now so they render without bundling. To ship
/// brand-owned images later, download them into `assets/images/` and point
/// these constants at the asset paths (and switch call sites to Image.asset).
class LifeNestImagery {
  const LifeNestImagery._();

  static const String _q = '?auto=format&fit=crop&w=1000&q=70';

  /// Smiling, diverse people — the homepage hero (community + wellness).
  static const String homeHero =
      'https://images.unsplash.com/photo-1543269865-cbf427effbad$_q';

  /// A person on a wellness video / morning check-in.
  static const String wellnessVideo =
      'https://images.unsplash.com/photo-1600880292203-757bb62b4baf$_q';

  /// A practitioner / doctor consultation.
  static const String practitioner =
      'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d$_q';

  /// Fitness / movement.
  static const String fitness =
      'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b$_q';

  /// Herbal / traditional remedies.
  static const String herbal =
      'https://images.unsplash.com/photo-1512069772995-ec65ed45afd6$_q';

  /// Women's wellness / supportive care.
  static const String womensWellness =
      'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5$_q';

  /// A person livestreaming / talking to camera about health.
  static const String liveHealthTalk =
      'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e$_q';

  /// A support circle / people together.
  static const String supportCircle =
      'https://images.unsplash.com/photo-1552581234-26160f608093$_q';

  /// A themed image for each of the six districts, keyed by district id.
  static String forDistrict(String districtId) {
    switch (districtId) {
      case 'thrivemen':
        return fitness;
      case 'nextgen':
        return wellnessVideo;
      case 'medsphere':
        return practitioner;
      case 'herbalnest':
        return herbal;
      case 'fitcircle':
        return fitness;
      case 'vively':
      default:
        return womensWellness;
    }
  }
}
