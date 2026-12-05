// Dependency-free locale resolution and copy lookup for the mobile shell.
import 'dart:ui';

enum LifeNestCopyDomain { onboarding, lowBandwidth, healthSafety, wellness }

enum LifeNestCopyKey {
  onboardingWelcomeTitle(
    'onboarding.welcome.title',
    LifeNestCopyDomain.onboarding,
  ),
  onboardingWelcomeBody(
    'onboarding.welcome.body',
    LifeNestCopyDomain.onboarding,
  ),
  onboardingDistrictPrompt(
    'onboarding.district.prompt',
    LifeNestCopyDomain.onboarding,
  ),
  onboardingIdentitySafetyBody(
    'onboarding.identity.safety.body',
    LifeNestCopyDomain.onboarding,
  ),
  onboardingConsentReminder(
    'onboarding.consent.reminder',
    LifeNestCopyDomain.onboarding,
  ),
  lowBandwidthTextModeTitle(
    'low_bandwidth.text_mode.title',
    LifeNestCopyDomain.lowBandwidth,
  ),
  lowBandwidthTextModeEnabledLabel(
    'low_bandwidth.text_mode.enabled_label',
    LifeNestCopyDomain.lowBandwidth,
  ),
  lowBandwidthTextModeDisabledLabel(
    'low_bandwidth.text_mode.disabled_label',
    LifeNestCopyDomain.lowBandwidth,
  ),
  lowBandwidthTextModeAutoLabel(
    'low_bandwidth.text_mode.auto_label',
    LifeNestCopyDomain.lowBandwidth,
  ),
  lowBandwidthTextModeHint(
    'low_bandwidth.text_mode.hint',
    LifeNestCopyDomain.lowBandwidth,
  ),
  healthSafetyEducationalOnly(
    'health_safety.educational_only',
    LifeNestCopyDomain.healthSafety,
  ),
  healthSafetyReportInterpretation(
    'health_safety.report_interpretation',
    LifeNestCopyDomain.healthSafety,
  ),
  healthSafetyProfessionalReviewAvailable(
    'health_safety.professional_review.available',
    LifeNestCopyDomain.healthSafety,
  ),
  healthSafetyProfessionalReviewUnavailable(
    'health_safety.professional_review.unavailable',
    LifeNestCopyDomain.healthSafety,
  ),
  healthSafetyUrgentCare(
    'health_safety.urgent_care',
    LifeNestCopyDomain.healthSafety,
  ),
  wellnessCheckInTitle('wellness.check_in.title', LifeNestCopyDomain.wellness),
  wellnessCheckInBody('wellness.check_in.body', LifeNestCopyDomain.wellness),
  wellnessLocalSupportReminder(
    'wellness.local_support.reminder',
    LifeNestCopyDomain.wellness,
  ),
  wellnessPrivacyNote('wellness.privacy.note', LifeNestCopyDomain.wellness),
  lowBandwidthOfflineBannerTitle(
    'low_bandwidth.offline.banner.title',
    LifeNestCopyDomain.lowBandwidth,
  ),
  lowBandwidthOfflineBannerBody(
    'low_bandwidth.offline.banner.body',
    LifeNestCopyDomain.lowBandwidth,
  ),
  lowBandwidthSyncPausedLabel(
    'low_bandwidth.sync.paused_label',
    LifeNestCopyDomain.lowBandwidth,
  ),
  lowBandwidthRetryWhenOnlineLabel(
    'low_bandwidth.sync.retry_when_online_label',
    LifeNestCopyDomain.lowBandwidth,
  );

  const LifeNestCopyKey(this.id, this.domain);

  final String id;
  final LifeNestCopyDomain domain;
}

class LifeNestLocaleFoundation {
  const LifeNestLocaleFoundation._();

  static const Locale defaultLocale = Locale('en');
  static const Locale nigerianEnglishLocale = Locale('en', 'NG');

  static const List<Locale> supportedLocales = <Locale>[
    defaultLocale,
    nigerianEnglishLocale,
    Locale('en', 'GH'),
    Locale('fr'),
    Locale('es'),
    Locale('pt'),
    Locale('sw'),
    Locale('ha', 'NG'),
    Locale('ig', 'NG'),
    Locale('yo', 'NG'),
  ];

  static const Map<String, Locale> _supportedLocaleByTag = <String, Locale>{
    'en': defaultLocale,
    'en-NG': nigerianEnglishLocale,
    'en-GH': Locale('en', 'GH'),
    'fr': Locale('fr'),
    'es': Locale('es'),
    'pt': Locale('pt'),
    'sw': Locale('sw'),
    'ha-NG': Locale('ha', 'NG'),
    'ig-NG': Locale('ig', 'NG'),
    'yo-NG': Locale('yo', 'NG'),
  };

  static List<String> get supportedLanguageTags =>
      supportedLocales.map(languageTag).toList(growable: false);

  static bool isSupported(Locale locale) {
    return _supportedLocaleByTag.containsKey(languageTag(locale));
  }

  static Locale? supportedLocaleForTag(String tag) {
    return _supportedLocaleByTag[_canonicalTag(tag)];
  }

  static String languageTag(Locale locale) {
    final language = locale.languageCode.trim().toLowerCase();
    final script = locale.scriptCode?.trim();
    final country = locale.countryCode?.trim();
    final parts = <String>[if (language.isNotEmpty) language];

    if (script != null && script.isNotEmpty) {
      parts.add(_titleCaseScriptCode(script));
    }

    if (country != null && country.isNotEmpty) {
      parts.add(country.toUpperCase());
    }

    return parts.isEmpty ? 'und' : parts.join('-');
  }

  static Locale? tryParse(String? value) {
    final rawValue = value?.trim();
    if (rawValue == null || rawValue.isEmpty) {
      return null;
    }

    final parts = rawValue
        .replaceAll('_', '-')
        .split('-')
        .where((part) => part.trim().isNotEmpty)
        .map((part) => part.trim())
        .toList(growable: false);

    if (parts.isEmpty) {
      return null;
    }

    final language = parts.first.toLowerCase();
    if (!_languageCodePattern.hasMatch(language)) {
      return null;
    }

    String? scriptCode;
    String? countryCode;

    for (final part in parts.skip(1)) {
      if (scriptCode == null && _scriptCodePattern.hasMatch(part)) {
        scriptCode = _titleCaseScriptCode(part);
      } else if (countryCode == null && _countryCodePattern.hasMatch(part)) {
        countryCode = part.toUpperCase();
      }
    }

    return Locale.fromSubtags(
      languageCode: language,
      scriptCode: scriptCode,
      countryCode: countryCode,
    );
  }

  static String _canonicalTag(String tag) {
    final parsed = tryParse(tag);
    return parsed == null ? tag.trim() : languageTag(parsed);
  }

  static String _titleCaseScriptCode(String scriptCode) {
    final normalized = scriptCode.trim();
    if (normalized.isEmpty) {
      return normalized;
    }

    return normalized.substring(0, 1).toUpperCase() +
        normalized.substring(1).toLowerCase();
  }

  static final RegExp _languageCodePattern = RegExp(r'^[a-z]{2,3}$');
  static final RegExp _scriptCodePattern = RegExp(r'^[a-zA-Z]{4}$');
  static final RegExp _countryCodePattern = RegExp(r'^([a-zA-Z]{2}|[0-9]{3})$');
}

class LifeNestLocaleResolution {
  const LifeNestLocaleResolution({
    required this.requestedLocale,
    required this.resolvedLocale,
    required this.fallbackChain,
  });

  final Locale? requestedLocale;
  final Locale resolvedLocale;
  final List<Locale> fallbackChain;

  bool get usedFallback {
    final requested = requestedLocale;
    if (requested == null) {
      return false;
    }

    return LifeNestLocaleFoundation.languageTag(requested) !=
        LifeNestLocaleFoundation.languageTag(resolvedLocale);
  }

  bool get usedDefault {
    return LifeNestLocaleFoundation.languageTag(resolvedLocale) ==
            LifeNestLocaleFoundation.languageTag(
              LifeNestLocaleFoundation.defaultLocale,
            ) &&
        (requestedLocale == null || usedFallback);
  }
}

class LifeNestLocaleResolver {
  const LifeNestLocaleResolver._();

  static const Map<String, String> _languageFallbackTags = <String, String>{
    'en': 'en',
    'fr': 'fr',
    'es': 'es',
    'pt': 'pt',
    'sw': 'sw',
    'ha': 'ha-NG',
    'ig': 'ig-NG',
    'yo': 'yo-NG',
  };

  static LifeNestLocaleResolution resolve(Locale? requestedLocale) {
    final fallbackChain = _uniqueLocales(
      _fallbackCandidatesFor(requestedLocale),
    );

    for (final candidate in fallbackChain) {
      final supportedLocale = LifeNestLocaleFoundation.supportedLocaleForTag(
        LifeNestLocaleFoundation.languageTag(candidate),
      );
      if (supportedLocale != null) {
        return LifeNestLocaleResolution(
          requestedLocale: requestedLocale,
          resolvedLocale: supportedLocale,
          fallbackChain: fallbackChain,
        );
      }
    }

    return LifeNestLocaleResolution(
      requestedLocale: requestedLocale,
      resolvedLocale: LifeNestLocaleFoundation.defaultLocale,
      fallbackChain: fallbackChain,
    );
  }

  static LifeNestLocaleResolution resolvePreferred(
    Iterable<Locale> preferredLocales,
  ) {
    final attemptedLocales = <Locale>[];

    for (final requestedLocale in preferredLocales) {
      final candidates = _uniqueLocales(
        _fallbackCandidatesFor(requestedLocale, includeDefault: false),
      );
      attemptedLocales.addAll(candidates);

      for (final candidate in candidates) {
        final supportedLocale = LifeNestLocaleFoundation.supportedLocaleForTag(
          LifeNestLocaleFoundation.languageTag(candidate),
        );
        if (supportedLocale != null) {
          return LifeNestLocaleResolution(
            requestedLocale: requestedLocale,
            resolvedLocale: supportedLocale,
            fallbackChain: _uniqueLocales(<Locale>[
              ...attemptedLocales,
              LifeNestLocaleFoundation.defaultLocale,
            ]),
          );
        }
      }
    }

    return resolve(null);
  }

  static Iterable<Locale> _fallbackCandidatesFor(
    Locale? requestedLocale, {
    bool includeDefault = true,
  }) sync* {
    if (requestedLocale != null) {
      yield _normalizedLocale(requestedLocale);

      final languageCode = requestedLocale.languageCode.toLowerCase();
      final languageFallbackTag = _languageFallbackTags[languageCode];
      final languageFallback = languageFallbackTag == null
          ? null
          : LifeNestLocaleFoundation.tryParse(languageFallbackTag);

      if (languageFallback != null) {
        yield languageFallback;
      }

      if (languageCode.isNotEmpty) {
        yield Locale(languageCode);
      }
    }

    if (includeDefault) {
      yield LifeNestLocaleFoundation.defaultLocale;
    }
  }

  static Locale _normalizedLocale(Locale locale) {
    return Locale.fromSubtags(
      languageCode: locale.languageCode.toLowerCase(),
      scriptCode: locale.scriptCode,
      countryCode: locale.countryCode?.toUpperCase(),
    );
  }

  static List<Locale> _uniqueLocales(Iterable<Locale> locales) {
    final seenTags = <String>{};
    final uniqueLocales = <Locale>[];

    for (final locale in locales) {
      final normalized = _normalizedLocale(locale);
      final tag = LifeNestLocaleFoundation.languageTag(normalized);
      if (seenTags.add(tag)) {
        uniqueLocales.add(normalized);
      }
    }

    return List<Locale>.unmodifiable(uniqueLocales);
  }
}

class LifeNestLocalization {
  factory LifeNestLocalization.resolve(Locale? locale) {
    return LifeNestLocalization._(
      LifeNestLocaleResolver.resolve(locale).resolvedLocale,
    );
  }

  const LifeNestLocalization.english()
    : locale = LifeNestLocaleFoundation.defaultLocale;

  const LifeNestLocalization._(this.locale);

  final Locale locale;

  String text(LifeNestCopyKey key) {
    return LifeNestCopyCatalog.text(key, locale);
  }

  Map<LifeNestCopyKey, String> textsForDomain(LifeNestCopyDomain domain) {
    return LifeNestCopyCatalog.textsForDomain(domain, locale);
  }
}

class LifeNestCopyCatalog {
  const LifeNestCopyCatalog._();

  static const List<LifeNestCopyKey> onboardingKeys = <LifeNestCopyKey>[
    LifeNestCopyKey.onboardingWelcomeTitle,
    LifeNestCopyKey.onboardingWelcomeBody,
    LifeNestCopyKey.onboardingDistrictPrompt,
    LifeNestCopyKey.onboardingIdentitySafetyBody,
    LifeNestCopyKey.onboardingConsentReminder,
  ];

  static const List<LifeNestCopyKey> lowBandwidthKeys = <LifeNestCopyKey>[
    LifeNestCopyKey.lowBandwidthTextModeTitle,
    LifeNestCopyKey.lowBandwidthTextModeEnabledLabel,
    LifeNestCopyKey.lowBandwidthTextModeDisabledLabel,
    LifeNestCopyKey.lowBandwidthTextModeAutoLabel,
    LifeNestCopyKey.lowBandwidthTextModeHint,
    LifeNestCopyKey.lowBandwidthOfflineBannerTitle,
    LifeNestCopyKey.lowBandwidthOfflineBannerBody,
    LifeNestCopyKey.lowBandwidthSyncPausedLabel,
    LifeNestCopyKey.lowBandwidthRetryWhenOnlineLabel,
  ];

  static const List<LifeNestCopyKey> healthSafetyKeys = <LifeNestCopyKey>[
    LifeNestCopyKey.healthSafetyEducationalOnly,
    LifeNestCopyKey.healthSafetyReportInterpretation,
    LifeNestCopyKey.healthSafetyProfessionalReviewAvailable,
    LifeNestCopyKey.healthSafetyProfessionalReviewUnavailable,
    LifeNestCopyKey.healthSafetyUrgentCare,
  ];

  static const List<LifeNestCopyKey> wellnessKeys = <LifeNestCopyKey>[
    LifeNestCopyKey.wellnessCheckInTitle,
    LifeNestCopyKey.wellnessCheckInBody,
    LifeNestCopyKey.wellnessLocalSupportReminder,
    LifeNestCopyKey.wellnessPrivacyNote,
  ];

  static List<LifeNestCopyKey> keysForDomain(LifeNestCopyDomain domain) {
    switch (domain) {
      case LifeNestCopyDomain.onboarding:
        return onboardingKeys;
      case LifeNestCopyDomain.lowBandwidth:
        return lowBandwidthKeys;
      case LifeNestCopyDomain.healthSafety:
        return healthSafetyKeys;
      case LifeNestCopyDomain.wellness:
        return wellnessKeys;
    }
  }

  static String text(LifeNestCopyKey key, Locale? locale) {
    final resolvedLocale = LifeNestLocaleResolver.resolve(
      locale,
    ).resolvedLocale;

    for (final tag in _copyFallbackTagsFor(resolvedLocale)) {
      final copy = _copyByLocaleTag[tag]?[key];
      if (copy != null && copy.trim().isNotEmpty) {
        return copy;
      }
    }

    return _englishCopy[key] ?? key.id;
  }

  static Map<LifeNestCopyKey, String> textsForDomain(
    LifeNestCopyDomain domain,
    Locale? locale,
  ) {
    return Map<LifeNestCopyKey, String>.unmodifiable(<LifeNestCopyKey, String>{
      for (final key in keysForDomain(domain)) key: text(key, locale),
    });
  }

  static bool healthSafetyCopyIsNonDiagnostic(String copy) {
    final normalized = copy.toLowerCase().trim();
    if (normalized.isEmpty) {
      return false;
    }

    final makesDiagnosticClaim = _diagnosticClaimPatterns.any(
      (pattern) => pattern.hasMatch(normalized),
    );
    if (makesDiagnosticClaim) {
      return false;
    }

    return _healthSafetyAnchors.any(normalized.contains);
  }

  static bool wellnessCopyIsSupportive(String copy) {
    final normalized = copy.toLowerCase().trim();
    if (normalized.isEmpty) {
      return false;
    }

    final makesDiagnosticClaim = _diagnosticClaimPatterns.any(
      (pattern) => pattern.hasMatch(normalized),
    );
    if (makesDiagnosticClaim) {
      return false;
    }

    return _wellnessSupportAnchors.any(normalized.contains);
  }

  static Iterable<String> _copyFallbackTagsFor(Locale locale) sync* {
    final tag = LifeNestLocaleFoundation.languageTag(locale);
    final languageCode = locale.languageCode.toLowerCase();
    final parentTag = _copyParentByTag[tag];
    final tags = <String>[
      tag,
      if (parentTag != null) parentTag,
      if (languageCode != tag) languageCode,
      LifeNestLocaleFoundation.languageTag(
        LifeNestLocaleFoundation.defaultLocale,
      ),
    ];
    final seenTags = <String>{};

    for (final fallbackTag in tags) {
      if (seenTags.add(fallbackTag)) {
        yield fallbackTag;
      }
    }
  }

  static const Map<String, String> _copyParentByTag = <String, String>{
    'ha-NG': 'en-NG',
    'ig-NG': 'en-NG',
    'yo-NG': 'en-NG',
  };

  static const Map<LifeNestCopyKey, String> _englishCopy =
      <LifeNestCopyKey, String>{
        LifeNestCopyKey.onboardingWelcomeTitle: 'Welcome to LifeNest',
        LifeNestCopyKey.onboardingWelcomeBody:
            'Set up care, learning, community, commerce, and health tools '
            'around the way your life moves.',
        LifeNestCopyKey.onboardingDistrictPrompt:
            'Choose the LifeNest districts you want to see first.',
        LifeNestCopyKey.onboardingIdentitySafetyBody:
            'Use clear identity details so recovery, privacy, and consent '
            'settings can protect your account.',
        LifeNestCopyKey.onboardingConsentReminder:
            'Parent or guardian review is optional. It does not lock NextGen '
            'or record legal consent.',
        LifeNestCopyKey.lowBandwidthTextModeTitle: 'Text mode',
        LifeNestCopyKey.lowBandwidthTextModeEnabledLabel:
            'Text-only, lighter data use',
        LifeNestCopyKey.lowBandwidthTextModeDisabledLabel: 'Media mode',
        LifeNestCopyKey.lowBandwidthTextModeAutoLabel: 'Auto on slow networks',
        LifeNestCopyKey.lowBandwidthTextModeHint:
            'Use simpler layouts and fewer media previews when bandwidth is '
            'limited.',
        LifeNestCopyKey.lowBandwidthOfflineBannerTitle: 'You are offline',
        LifeNestCopyKey.lowBandwidthOfflineBannerBody:
            'Saved items and text-only views stay available. New actions will '
            'sync when you reconnect.',
        LifeNestCopyKey.lowBandwidthSyncPausedLabel: 'Sync paused',
        LifeNestCopyKey.lowBandwidthRetryWhenOnlineLabel: 'Retry when online',
        LifeNestCopyKey.healthSafetyEducationalOnly:
            'Educational context only. This is not medical advice or a '
            'diagnosis.',
        LifeNestCopyKey.healthSafetyReportInterpretation:
            'Use this to prepare questions for a professional. It is not a '
            'diagnosis, treatment plan, or urgent-care decision.',
        LifeNestCopyKey.healthSafetyProfessionalReviewAvailable:
            'A licensed professional can review this before you act.',
        LifeNestCopyKey.healthSafetyProfessionalReviewUnavailable:
            'Professional review is not available from this surface yet.',
        LifeNestCopyKey.healthSafetyUrgentCare:
            'If symptoms feel urgent, seek local emergency care now.',
        LifeNestCopyKey.wellnessCheckInTitle: 'Wellness check-in',
        LifeNestCopyKey.wellnessCheckInBody:
            'Track mood, routines, sleep, movement, and care notes in a way '
            'that fits your day.',
        LifeNestCopyKey.wellnessLocalSupportReminder:
            'Use wellness notes to prepare for support from trusted people or '
            'licensed professionals.',
        LifeNestCopyKey.wellnessPrivacyNote:
            'Wellness sharing stays under your consent and privacy settings.',
      };

  static const Map<String, Map<LifeNestCopyKey, String>>
  _copyByLocaleTag = <String, Map<LifeNestCopyKey, String>>{
    'en': _englishCopy,
    'en-NG': <LifeNestCopyKey, String>{
      LifeNestCopyKey.onboardingWelcomeBody:
          'Set up LifeNest around care, learning, markets, creator work, '
          'and community that fit your day.',
      LifeNestCopyKey.onboardingDistrictPrompt:
          'Pick the districts that match home, work, care, learning, and '
          'community needs.',
      LifeNestCopyKey.onboardingIdentitySafetyBody:
          'Use clear identity details so recovery, privacy, consent, and '
          'trusted-contact flows can protect your account.',
      LifeNestCopyKey.lowBandwidthTextModeTitle: 'Low-data text mode',
      LifeNestCopyKey.lowBandwidthTextModeEnabledLabel:
          'Text-first for lighter data use',
      LifeNestCopyKey.lowBandwidthTextModeAutoLabel:
          'Auto when the network is slow',
      LifeNestCopyKey.lowBandwidthOfflineBannerBody:
          'Saved text views and queued actions stay available. LifeNest '
          'will sync when your network returns.',
      LifeNestCopyKey.wellnessCheckInBody:
          'Track mood, rest, movement, care notes, and support from home, '
          'school, work, or care circles.',
      LifeNestCopyKey.wellnessLocalSupportReminder:
          'Use wellness notes to prepare for trusted support, clinic '
          'visits, or licensed professional review.',
    },
    'en-GH': <LifeNestCopyKey, String>{
      LifeNestCopyKey.onboardingWelcomeBody:
          'Set up LifeNest around care, learning, work, commerce, and '
          'community across your day.',
      LifeNestCopyKey.lowBandwidthTextModeTitle: 'Low-data text mode',
      LifeNestCopyKey.lowBandwidthOfflineBannerBody:
          'Saved text views and queued actions stay available. LifeNest '
          'will sync when your network returns.',
      LifeNestCopyKey.wellnessCheckInBody:
          'Track mood, rest, movement, care notes, and family or '
          'community support across your day.',
    },
    'sw': <LifeNestCopyKey, String>{
      LifeNestCopyKey.onboardingWelcomeBody:
          'Set up LifeNest around care, learning, community, and lighter '
          'data use.',
      LifeNestCopyKey.lowBandwidthTextModeTitle: 'Text mode ya data kidogo',
      LifeNestCopyKey.lowBandwidthOfflineBannerTitle: 'Offline',
      LifeNestCopyKey.wellnessCheckInBody:
          'Track mood, rest, movement, care notes, and community support '
          'with lighter data use.',
    },
    'fr': <LifeNestCopyKey, String>{
      LifeNestCopyKey.onboardingWelcomeTitle: 'Bienvenue dans LifeNest',
      LifeNestCopyKey.onboardingDistrictPrompt:
          'Choisissez les districts LifeNest a voir en premier.',
      LifeNestCopyKey.lowBandwidthTextModeTitle: 'Mode texte',
      LifeNestCopyKey.lowBandwidthOfflineBannerTitle: 'Hors ligne',
      LifeNestCopyKey.lowBandwidthRetryWhenOnlineLabel: 'Reessayez en ligne',
      LifeNestCopyKey.wellnessCheckInTitle: 'Suivi bien-etre',
    },
    'es': <LifeNestCopyKey, String>{
      LifeNestCopyKey.onboardingWelcomeTitle: 'Bienvenido a LifeNest',
      LifeNestCopyKey.onboardingDistrictPrompt:
          'Elige los distritos de LifeNest que quieres ver primero.',
      LifeNestCopyKey.lowBandwidthTextModeTitle: 'Modo texto',
      LifeNestCopyKey.lowBandwidthOfflineBannerTitle: 'Sin conexion',
      LifeNestCopyKey.lowBandwidthRetryWhenOnlineLabel: 'Reintentar en linea',
      LifeNestCopyKey.wellnessCheckInTitle: 'Registro de bienestar',
    },
    'pt': <LifeNestCopyKey, String>{
      LifeNestCopyKey.onboardingWelcomeTitle: 'Bem-vindo ao LifeNest',
      LifeNestCopyKey.onboardingDistrictPrompt:
          'Escolha os distritos do LifeNest que quer ver primeiro.',
      LifeNestCopyKey.lowBandwidthTextModeTitle: 'Modo texto',
      LifeNestCopyKey.lowBandwidthOfflineBannerTitle: 'Sem conexao',
      LifeNestCopyKey.lowBandwidthRetryWhenOnlineLabel:
          'Tentar novamente online',
      LifeNestCopyKey.wellnessCheckInTitle: 'Check-in de bem-estar',
    },
  };

  static final List<RegExp> _diagnosticClaimPatterns = <RegExp>[
    RegExp(r'\byou have\b'),
    RegExp(r'\bwe found that you\b'),
    RegExp(r'\bdiagnose\b'),
    RegExp(r'\bdiagnoses\b'),
    RegExp(r'\bdiagnosis is\b'),
    RegExp(r'\bdiagnosed with\b'),
    RegExp(r'\bconfirmed diagnosis\b'),
    RegExp(r'\bstart treatment\b'),
    RegExp(r'\bstop medication\b'),
    RegExp(r'\btake [a-z0-9 -]+ medication\b'),
    RegExp(r'\bcure\b'),
    RegExp(r'\bguaranteed\b'),
  ];

  static const List<String> _healthSafetyAnchors = <String>[
    'not medical advice',
    'not a diagnosis',
    'professional',
    'urgent',
    'emergency',
    'educational',
    'questions',
  ];

  static const List<String> _wellnessSupportAnchors = <String>[
    'wellness',
    'mood',
    'routine',
    'sleep',
    'movement',
    'care',
    'support',
    'privacy',
    'consent',
    'trusted',
    'licensed',
    'professional',
    'rest',
    'community',
    'bien',
    'bienestar',
    'bem-estar',
  ];
}
