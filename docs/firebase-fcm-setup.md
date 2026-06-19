# Firebase FCM Setup

## Backend Environment Variables

Add these to your `.env` file (and Render environment settings):

```env
# Firebase Admin SDK — obtain from Firebase Console → Project Settings → Service Accounts
FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----\n"
```

> **FIREBASE_PRIVATE_KEY**: Copy the raw key from the downloaded JSON file.
> Render (and most env editors) store it as a single line with literal `\n` sequences.
> The service reads it and replaces `\n` with real newlines at runtime.

## Flutter Configuration

1. Download `google-services.json` (Android) from Firebase Console → Project Settings → Your Apps.
2. Place it at `apps/mobile/android/app/google-services.json`.
3. Download `GoogleService-Info.plist` (iOS) and place it at `apps/mobile/ios/Runner/GoogleService-Info.plist`.

No Dart-side env vars are needed — firebase_core reads these native config files automatically.

## Firebase Console Manual Steps

1. **Create a Firebase project** at https://console.firebase.google.com/
2. **Register apps**:
   - Android: use your app's `applicationId` (e.g. `com.lifenest.mobile`)
   - iOS: use your app's `Bundle ID`
3. **Enable Cloud Messaging**: Firebase Console → Cloud Messaging (no action needed — enabled by default for new projects)
4. **Generate a service account key**:
   - Firebase Console → Project Settings → Service Accounts → Generate new private key
   - Copy `project_id`, `client_email`, and `private_key` into the backend env vars above
5. **Android — add the plugin** to `apps/mobile/android/app/build.gradle`:
   ```groovy
   apply plugin: 'com.google.gms.google-services'
   ```
   And to `apps/mobile/android/build.gradle` (project level):
   ```groovy
   classpath 'com.google.gms:google-services:4.4.0'
   ```
6. **iOS — add capability**: Xcode → Runner target → Signing & Capabilities → + Push Notifications
7. **iOS — background modes**: Xcode → Runner target → Signing & Capabilities → Background Modes → check "Remote notifications"

## FCM Topics

Register users to topics after authentication. Example topics used in the app:

| Topic | Purpose |
|---|---|
| `system` | Platform-wide announcements |
| `creator_{id}` | Creator-specific updates for followers |
| `livestream_{id}` | Livestream reminders for a specific stream |

## Testing

Send a test message via Firebase Console → Cloud Messaging → Send your first message,
or use the Admin SDK directly:

```typescript
await fcmService.sendToUser(userId, {
  title: 'Test',
  body: 'Hello from LifeNest',
  data: { type: 'system' },
});
```
