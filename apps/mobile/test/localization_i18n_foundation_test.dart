// Keeps the bounded i18n slice isolated from generated Flutter l10n.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/localization/lifenest_localization.dart';
import 'package:lifenest_mobile/main.dart';

void main() {
  test('English default locale exists and covers every copy key', () {
    expect(
      LifeNestLocaleFoundation.supportedLocales,
      contains(LifeNestLocaleFoundation.defaultLocale),
    );

    const english = LifeNestLocalization.english();

    for (final key in LifeNestCopyKey.values) {
      expect(
        english.text(key).trim(),
        isNotEmpty,
        reason: '${key.id} should have default English copy.',
      );
    }
  });

  test('copy domain key groups cover every key once', () {
    final groupedKeys = <LifeNestCopyKey>[
      for (final domain in LifeNestCopyDomain.values)
        ...LifeNestCopyCatalog.keysForDomain(domain),
    ];

    expect(groupedKeys, unorderedEquals(LifeNestCopyKey.values));
    expect(groupedKeys.toSet(), hasLength(groupedKeys.length));

    for (final domain in LifeNestCopyDomain.values) {
      final keys = LifeNestCopyCatalog.keysForDomain(domain);
      expect(keys, isNotEmpty, reason: '$domain should expose copy keys.');
      expect(
        keys.every((key) => key.domain == domain),
        isTrue,
        reason: '$domain should not include keys from another domain.',
      );
      expect(
        LifeNestLocalization.english().textsForDomain(domain).keys,
        orderedEquals(keys),
      );
    }
  });

  test('locale resolution falls back beyond Africa and Nigeria', () {
    final mexicoSpanish = LifeNestLocaleResolver.resolve(
      const Locale('es', 'MX'),
    );
    expect(mexicoSpanish.resolvedLocale, const Locale('es'));
    expect(mexicoSpanish.usedFallback, isTrue);

    final canadaFrench = LifeNestLocaleResolver.resolve(
      const Locale('fr', 'CA'),
    );
    expect(canadaFrench.resolvedLocale, const Locale('fr'));
    expect(canadaFrench.usedFallback, isTrue);

    final japanJapanese = LifeNestLocaleResolver.resolve(
      const Locale('ja', 'JP'),
    );
    expect(
      japanJapanese.resolvedLocale,
      LifeNestLocaleFoundation.defaultLocale,
    );
    expect(japanJapanese.usedDefault, isTrue);
  });

  test('preferred locale resolution skips unsupported first choices', () {
    final resolution = LifeNestLocaleResolver.resolvePreferred(const <Locale>[
      Locale('ja', 'JP'),
      Locale('pt', 'BR'),
    ]);

    expect(resolution.resolvedLocale, const Locale('pt'));
    expect(
      resolution.fallbackChain.map(LifeNestLocaleFoundation.languageTag),
      containsAll(<String>['ja-JP', 'pt-BR', 'pt', 'en']),
    );
  });

  test(
    'onboarding copy can adapt culturally while keeping English fallback',
    () {
      const english = LifeNestLocalization.english();
      final nigerianEnglish = LifeNestLocalization.resolve(
        const Locale('en', 'NG'),
      );
      final yorubaNigeria = LifeNestLocalization.resolve(
        const Locale('yo', 'NG'),
      );

      expect(
        nigerianEnglish.text(LifeNestCopyKey.onboardingWelcomeBody),
        isNot(english.text(LifeNestCopyKey.onboardingWelcomeBody)),
      );
      expect(
        yorubaNigeria.text(LifeNestCopyKey.onboardingWelcomeBody),
        nigerianEnglish.text(LifeNestCopyKey.onboardingWelcomeBody),
      );
      expect(
        yorubaNigeria.text(LifeNestCopyKey.onboardingWelcomeTitle),
        english.text(LifeNestCopyKey.onboardingWelcomeTitle),
      );
    },
  );

  test('low-bandwidth text-mode flag labels are available', () {
    final nigerianEnglish = LifeNestLocalization.resolve(
      const Locale('en', 'NG'),
    );
    final yorubaNigeria = LifeNestLocalization.resolve(
      const Locale('yo', 'NG'),
    );

    expect(
      nigerianEnglish.text(LifeNestCopyKey.lowBandwidthTextModeTitle),
      'Low-data text mode',
    );
    expect(
      nigerianEnglish.text(LifeNestCopyKey.lowBandwidthTextModeEnabledLabel),
      'Text-first for lighter data use',
    );
    expect(
      nigerianEnglish.text(LifeNestCopyKey.lowBandwidthTextModeDisabledLabel),
      'Media mode',
    );
    expect(
      nigerianEnglish.text(LifeNestCopyKey.lowBandwidthOfflineBannerTitle),
      'You are offline',
    );
    expect(
      nigerianEnglish.text(LifeNestCopyKey.lowBandwidthOfflineBannerBody),
      'Saved text views and queued actions stay available. LifeNest will sync '
      'when your network returns.',
    );
    expect(
      yorubaNigeria.text(LifeNestCopyKey.lowBandwidthOfflineBannerBody),
      nigerianEnglish.text(LifeNestCopyKey.lowBandwidthOfflineBannerBody),
    );
    expect(
      LifeNestLocalization.resolve(
        const Locale('fr'),
      ).text(LifeNestCopyKey.lowBandwidthRetryWhenOnlineLabel),
      'Reessayez en ligne',
    );
  });

  test('wellness copy adapts regionally while staying supportive', () {
    const english = LifeNestLocalization.english();
    final nigerianEnglish = LifeNestLocalization.resolve(
      const Locale('en', 'NG'),
    );
    final ghanaianEnglish = LifeNestLocalization.resolve(
      const Locale('en', 'GH'),
    );
    final yorubaNigeria = LifeNestLocalization.resolve(
      const Locale('yo', 'NG'),
    );

    expect(
      nigerianEnglish.text(LifeNestCopyKey.wellnessCheckInBody),
      isNot(english.text(LifeNestCopyKey.wellnessCheckInBody)),
    );
    expect(
      ghanaianEnglish.text(LifeNestCopyKey.wellnessCheckInBody),
      isNot(english.text(LifeNestCopyKey.wellnessCheckInBody)),
    );
    expect(
      yorubaNigeria.text(LifeNestCopyKey.wellnessCheckInBody),
      nigerianEnglish.text(LifeNestCopyKey.wellnessCheckInBody),
    );
    expect(
      yorubaNigeria.text(LifeNestCopyKey.wellnessCheckInTitle),
      english.text(LifeNestCopyKey.wellnessCheckInTitle),
    );

    for (final locale in LifeNestLocaleFoundation.supportedLocales) {
      for (final key in LifeNestCopyCatalog.wellnessKeys) {
        final copy = LifeNestCopyCatalog.text(key, locale);

        expect(
          LifeNestCopyCatalog.wellnessCopyIsSupportive(copy),
          isTrue,
          reason:
              '${LifeNestLocaleFoundation.languageTag(locale)} ${key.id} '
              'must stay supportive and non-diagnostic.',
        );
      }
    }

    expect(
      LifeNestCopyCatalog.wellnessCopyIsSupportive(
        'You have malaria. Start treatment now.',
      ),
      isFalse,
    );
  });

  test('health-safety copy never becomes diagnostic', () {
    for (final locale in LifeNestLocaleFoundation.supportedLocales) {
      for (final key in LifeNestCopyCatalog.healthSafetyKeys) {
        final copy = LifeNestCopyCatalog.text(key, locale);

        expect(
          LifeNestCopyCatalog.healthSafetyCopyIsNonDiagnostic(copy),
          isTrue,
          reason:
              '${LifeNestLocaleFoundation.languageTag(locale)} ${key.id} '
              'must stay educational, escalatory, or professional-review copy.',
        );
      }
    }

    expect(
      LifeNestCopyCatalog.healthSafetyCopyIsNonDiagnostic(
        'You have malaria. Start treatment now.',
      ),
      isFalse,
    );
  });

  testWidgets('LifeNestApp activates supported locale resolution', (
    tester,
  ) async {
    await tester.pumpWidget(const LifeNestApp());

    final app = tester.widget<MaterialApp>(find.byType(MaterialApp));

    expect(app.supportedLocales, LifeNestLocaleFoundation.supportedLocales);
    expect(app.localeResolutionCallback, isNotNull);
    expect(app.localeListResolutionCallback, isNotNull);

    expect(
      app.localeResolutionCallback!(
        const Locale('es', 'MX'),
        LifeNestLocaleFoundation.supportedLocales,
      ),
      const Locale('es'),
    );
    expect(
      app.localeListResolutionCallback!(const <Locale>[
        Locale('ja', 'JP'),
        Locale('pt', 'BR'),
      ], LifeNestLocaleFoundation.supportedLocales),
      const Locale('pt'),
    );
  });
}
