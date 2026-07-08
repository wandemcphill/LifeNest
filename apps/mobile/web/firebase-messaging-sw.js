// FCM background-message handler for web. The firebase_messaging web plugin
// auto-registers this file (fixed name/path — do not rename or move it).
//
// Runs in a service-worker context, isolated from the compiled Dart app, so
// it needs its own Firebase config. The __TOKEN__ placeholders below are
// substituted at Docker build time (see apps/mobile/Dockerfile) with the same
// values passed to `flutter build web` via --dart-define. They default to
// empty strings when no Web app is configured yet — in that case
// firebase.initializeApp() below throws inside the worker, which the browser
// only logs; it does not break the app, it just means web push stays off.
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: '__LIFENEST_FIREBASE_WEB_API_KEY__',
  appId: '__LIFENEST_FIREBASE_WEB_APP_ID__',
  messagingSenderId: '__LIFENEST_FIREBASE_MESSAGING_SENDER_ID__',
  projectId: '__LIFENEST_FIREBASE_PROJECT_ID__',
  authDomain: '__LIFENEST_FIREBASE_AUTH_DOMAIN__',
  storageBucket: '__LIFENEST_FIREBASE_STORAGE_BUCKET__',
});

const messaging = firebase.messaging();

// Fires when a push arrives while no LifeNest tab has focus. Foreground
// messages are instead handled in Dart (see fcm_notification_service.dart),
// so this only needs to surface a system notification.
messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || payload.data?.title || 'LifeNest';
  const body = payload.notification?.body || payload.data?.body;
  self.registration.showNotification(title, {
    body: body,
    data: payload.data,
  });
});
