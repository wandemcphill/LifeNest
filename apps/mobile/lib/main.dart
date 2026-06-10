import 'package:flutter/material.dart';

import 'core/localization/lifenest_localization.dart';
import 'core/navigation/lifenest_route_dispatcher.dart';
import 'core/providers/lifenest_providers.dart';
import 'core/theme.dart';
import 'features/auth/auth.dart';

void main() {
  runApp(const LifeNestApp());
}

class LifeNestApp extends StatelessWidget {
  const LifeNestApp({super.key, this.onGenerateRoute, this.providers});

  final RouteFactory? onGenerateRoute;
  final LifeNestProviders? providers;

  @override
  Widget build(BuildContext context) {
    final appProviders = providers ?? LifeNestProviders.fromEnvironment();
    return MaterialApp(
      title: 'LifeNest',
      debugShowCheckedModeBanner: false,
      theme: LifeNestTheme.light(),
      supportedLocales: LifeNestLocaleFoundation.supportedLocales,
      localeResolutionCallback: (locale, _) {
        return LifeNestLocaleResolver.resolve(locale).resolvedLocale;
      },
      localeListResolutionCallback: (locales, _) {
        return LifeNestLocaleResolver.resolvePreferred(
          locales ?? const <Locale>[],
        ).resolvedLocale;
      },
      home: LifeNestStartupGate(providers: appProviders),
      onGenerateRoute:
          onGenerateRoute ?? LifeNestRouteDispatcher.onGenerateRoute,
    );
  }
}
