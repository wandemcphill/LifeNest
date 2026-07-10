import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';

import 'core/firebase/lifenest_firebase_web_options.dart';
import 'core/localization/lifenest_localization.dart';
import 'core/navigation/lifenest_route_dispatcher.dart';
import 'core/providers/lifenest_providers.dart';
import 'core/theme.dart';
import 'features/auth/auth.dart';

final _navigatorKey = GlobalKey<NavigatorState>();

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  try {
    if (!kIsWeb) {
      try {
        await Firebase.initializeApp();
      } catch (error, stackTrace) {
        // Push notifications are non-critical to launching the app. Log and keep
        // going rather than crashing before the UI renders.
        debugPrint('Firebase initialization failed: $error\n$stackTrace');
      }
    } else {
      // Web can't read google-services.json — it needs an explicit
      // FirebaseOptions app, supplied via --dart-define at build time (see
      // lifenest_firebase_web_options.dart). Until a Web app is registered in
      // the Firebase console and configured, this is null and web push stays
      // disabled — the rest of the app is unaffected.
      final webOptions = lifeNestFirebaseWebOptions();
      if (webOptions != null) {
        try {
          await Firebase.initializeApp(options: webOptions);
        } catch (error, stackTrace) {
          debugPrint('Firebase web initialization failed: $error\n$stackTrace');
        }
      }
    }

    runApp(
      LifeNestApp(
        navigatorKey: _navigatorKey,
        providers: LifeNestProviders.fromEnvironment(
          navigatorKey: _navigatorKey,
        ),
      ),
    );
  } catch (error, stackTrace) {
    // Any fatal startup error (e.g. bad runtime config) surfaces as a visible
    // screen instead of an instant crash-on-open.
    runApp(_LifeNestStartupError(error: error, stackTrace: stackTrace));
  }
}

class _LifeNestStartupError extends StatelessWidget {
  const _LifeNestStartupError({required this.error, required this.stackTrace});

  final Object error;
  final StackTrace stackTrace;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      home: Scaffold(
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Center(
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.error_outline, size: 48),
                    const SizedBox(height: 16),
                    const Text(
                      'LifeNest could not start',
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                      ),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 8),
                    Text('$error', textAlign: TextAlign.center),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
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
      // Bind route generation to the SAME providers instance the user signs
      // in through. `LifeNestRouteDispatcher.onGenerateRoute` (the fallback)
      // is bound to its own separate LifeNestProviders.fromEnvironment(),
      // which never sees this session's access token -- any named-route
      // push (search, settings, cart, wallet, etc. all call
      // Navigator.pushNamed without explicit arguments) would silently hit
      // the API with no auth and an empty session store.
      onGenerateRoute:
          onGenerateRoute ??
          LifeNestRouteDispatcher.onGenerateRouteWithProviders(appProviders),
    );
  }
}
