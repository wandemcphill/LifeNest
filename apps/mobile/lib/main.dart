import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';

import 'core/localization/lifenest_localization.dart';
import 'core/navigation/lifenest_route_dispatcher.dart';
import 'core/providers/lifenest_providers.dart';
import 'core/theme.dart';
import 'features/auth/auth.dart';

final _navigatorKey = GlobalKey<NavigatorState>();

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp();
  runApp(
    LifeNestApp(
      navigatorKey: _navigatorKey,
      providers: LifeNestProviders.fromEnvironment(navigatorKey: _navigatorKey),
    ),
  );
}

class LifeNestApp extends StatelessWidget {
  const LifeNestApp({
    super.key,
    this.onGenerateRoute,
    this.providers,
    this.navigatorKey,
  });

  final RouteFactory? onGenerateRoute;
  final LifeNestProviders? providers;
  final GlobalKey<NavigatorState>? navigatorKey;

  @override
  Widget build(BuildContext context) {
    final appProviders = providers ?? LifeNestProviders.fromEnvironment();
    return MaterialApp(
      title: 'LifeNest',
      debugShowCheckedModeBanner: false,
      theme: LifeNestTheme.light(),
      navigatorKey: navigatorKey,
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
