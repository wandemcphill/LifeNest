import 'package:flutter/material.dart';

import 'core/localization/lifenest_localization.dart';
import 'core/navigation/lifenest_go_router.dart';
import 'core/navigation/lifenest_route_dispatcher.dart';
import 'core/theme.dart';

void main() {
  runApp(const LifeNestApp());
}

class LifeNestApp extends StatelessWidget {
  const LifeNestApp({super.key, this.onGenerateRoute});

  final RouteFactory? onGenerateRoute;

  @override
  Widget build(BuildContext context) {
    if (onGenerateRoute == null) {
      return MaterialApp.router(
        title: 'LifeNest',
        debugShowCheckedModeBanner: false,
        theme: LifeNestTheme.build(),
        supportedLocales: LifeNestLocaleFoundation.supportedLocales,
        localeResolutionCallback: (locale, _) {
          return LifeNestLocaleResolver.resolve(locale).resolvedLocale;
        },
        localeListResolutionCallback: (locales, _) {
          return LifeNestLocaleResolver.resolvePreferred(
            locales ?? const <Locale>[],
          ).resolvedLocale;
        },
        routerConfig: LifeNestGoRouter.create(),
      );
    }

    return MaterialApp(
      title: 'LifeNest',
      debugShowCheckedModeBanner: false,
      theme: LifeNestTheme.build(),
      supportedLocales: LifeNestLocaleFoundation.supportedLocales,
      localeResolutionCallback: (locale, _) {
        return LifeNestLocaleResolver.resolve(locale).resolvedLocale;
      },
      localeListResolutionCallback: (locales, _) {
        return LifeNestLocaleResolver.resolvePreferred(
          locales ?? const <Locale>[],
        ).resolvedLocale;
      },
      initialRoute: '/',
      onGenerateRoute:
          onGenerateRoute ?? LifeNestRouteDispatcher.onGenerateRoute,
    );
  }
}
