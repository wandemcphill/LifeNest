import 'package:firebase_core/firebase_core.dart';

const _apiKey = String.fromEnvironment('LIFENEST_FIREBASE_WEB_API_KEY');
const _appId = String.fromEnvironment('LIFENEST_FIREBASE_WEB_APP_ID');
const _messagingSenderId = String.fromEnvironment(
  'LIFENEST_FIREBASE_MESSAGING_SENDER_ID',
  defaultValue: '908717021884',
);
const _projectId = String.fromEnvironment(
  'LIFENEST_FIREBASE_PROJECT_ID',
  defaultValue: 'lifenest-b75a0',
);
const _authDomain = String.fromEnvironment(
  'LIFENEST_FIREBASE_AUTH_DOMAIN',
  defaultValue: 'lifenest-b75a0.firebaseapp.com',
);
const _storageBucket = String.fromEnvironment(
  'LIFENEST_FIREBASE_STORAGE_BUCKET',
  defaultValue: 'lifenest-b75a0.firebasestorage.app',
);

/// Web push (FCM) needs an explicit [FirebaseOptions] app — unlike
/// Android/iOS, the web SDK can't read `google-services.json`. Returns null
/// (and the app skips Firebase entirely on web, same as before this file
/// existed) until a Web app has been registered for the `lifenest-b75a0`
/// project in the Firebase console and its web API key + app ID are supplied
/// via `--dart-define` at build time. See apps/mobile/Dockerfile.
FirebaseOptions? lifeNestFirebaseWebOptions() {
  final apiKey = _apiKey.trim();
  final appId = _appId.trim();
  if (apiKey.isEmpty || appId.isEmpty) {
    return null;
  }
  return FirebaseOptions(
    apiKey: apiKey,
    appId: appId,
    messagingSenderId: _messagingSenderId,
    projectId: _projectId,
    authDomain: _authDomain,
    storageBucket: _storageBucket,
  );
}
