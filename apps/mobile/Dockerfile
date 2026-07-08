# LifeNest consumer app — Flutter web, built and served for Render.
#
# Render has no native Flutter runtime, so this is a Docker service. The build
# context is the REPO ROOT (dockerContext: .) because apps/mobile has a path
# dependency on packages/design-system.

# ---- Stage 1: build the Flutter web bundle ----
FROM ghcr.io/cirruslabs/flutter:stable AS build

WORKDIR /src
# Copy only what the Flutter build needs (the app + its path dependency).
COPY packages/design-system ./packages/design-system
COPY apps/mobile ./apps/mobile

WORKDIR /src/apps/mobile
RUN flutter pub get

# LIFENEST_ENV=production makes the app target the deployed backend. Without an
# explicit URL override it defaults to https://lifenest-api.onrender.com for
# both REST and realtime (see lifenest_providers.dart). Override the API URL by
# passing --build-arg LIFENEST_API_BASE_URL=... if the API moves to a custom
# domain.
ARG LIFENEST_API_BASE_URL=https://lifenest-api.onrender.com

# Web push (FCM). All empty by default, which leaves web push disabled — see
# lifenest_firebase_web_options.dart. To enable it: register a Web app for the
# lifenest-b75a0 Firebase project in the Firebase console, generate a Web Push
# certificate (VAPID key) under Project Settings > Cloud Messaging, then either
#   (a) fill in the ARG defaults below directly, or
#   (b) pass --build-arg LIFENEST_FIREBASE_WEB_API_KEY=... etc. at build time.
# Firebase web config values (API key, app ID, VAPID key) identify a client —
# like the Android/iOS ones already committed in google-services.json, they
# are NOT secret and are safe to commit here; access control lives in
# Firebase Security Rules / this backend's own auth, not in hiding these IDs.
# The sender ID / project ID / storage bucket / auth domain default to the
# existing lifenest-b75a0 project and rarely need overriding.
ARG LIFENEST_FIREBASE_WEB_API_KEY=""
ARG LIFENEST_FIREBASE_WEB_APP_ID=""
ARG LIFENEST_FIREBASE_WEB_VAPID_KEY=""
ARG LIFENEST_FIREBASE_MESSAGING_SENDER_ID="908717021884"
ARG LIFENEST_FIREBASE_PROJECT_ID="lifenest-b75a0"
ARG LIFENEST_FIREBASE_AUTH_DOMAIN="lifenest-b75a0.firebaseapp.com"
ARG LIFENEST_FIREBASE_STORAGE_BUCKET="lifenest-b75a0.firebasestorage.app"

RUN flutter build web --release \
    --dart-define=LIFENEST_ENV=production \
    --dart-define=LIFENEST_API_BASE_URL=${LIFENEST_API_BASE_URL} \
    --dart-define=LIFENEST_FIREBASE_WEB_API_KEY=${LIFENEST_FIREBASE_WEB_API_KEY} \
    --dart-define=LIFENEST_FIREBASE_WEB_APP_ID=${LIFENEST_FIREBASE_WEB_APP_ID} \
    --dart-define=LIFENEST_FIREBASE_WEB_VAPID_KEY=${LIFENEST_FIREBASE_WEB_VAPID_KEY} \
    --dart-define=LIFENEST_FIREBASE_MESSAGING_SENDER_ID=${LIFENEST_FIREBASE_MESSAGING_SENDER_ID} \
    --dart-define=LIFENEST_FIREBASE_PROJECT_ID=${LIFENEST_FIREBASE_PROJECT_ID} \
    --dart-define=LIFENEST_FIREBASE_AUTH_DOMAIN=${LIFENEST_FIREBASE_AUTH_DOMAIN} \
    --dart-define=LIFENEST_FIREBASE_STORAGE_BUCKET=${LIFENEST_FIREBASE_STORAGE_BUCKET}

# firebase-messaging-sw.js runs in its own service-worker context, isolated
# from the compiled Dart app, so the values above (already correct in
# main.dart.js via --dart-define) also need substituting into this static
# file. Flutter copies web/firebase-messaging-sw.js into build/web verbatim
# as part of `flutter build web`, so this runs after it.
RUN sed -i \
    -e "s|__LIFENEST_FIREBASE_WEB_API_KEY__|${LIFENEST_FIREBASE_WEB_API_KEY}|g" \
    -e "s|__LIFENEST_FIREBASE_WEB_APP_ID__|${LIFENEST_FIREBASE_WEB_APP_ID}|g" \
    -e "s|__LIFENEST_FIREBASE_MESSAGING_SENDER_ID__|${LIFENEST_FIREBASE_MESSAGING_SENDER_ID}|g" \
    -e "s|__LIFENEST_FIREBASE_PROJECT_ID__|${LIFENEST_FIREBASE_PROJECT_ID}|g" \
    -e "s|__LIFENEST_FIREBASE_AUTH_DOMAIN__|${LIFENEST_FIREBASE_AUTH_DOMAIN}|g" \
    -e "s|__LIFENEST_FIREBASE_STORAGE_BUCKET__|${LIFENEST_FIREBASE_STORAGE_BUCKET}|g" \
    build/web/firebase-messaging-sw.js

# ---- Stage 2: serve the static bundle on $PORT ----
FROM nginx:alpine AS serve

COPY --from=build /src/apps/mobile/build/web /usr/share/nginx/html
COPY apps/mobile/nginx.conf.template /etc/nginx/templates/default.conf.template

# nginx:alpine's entrypoint runs envsubst over /etc/nginx/templates/*.template
# into /etc/nginx/conf.d/ at startup. NGINX_ENVSUBST_FILTER=PORT restricts
# substitution to $PORT so nginx's own $uri variable is left intact. Render
# injects PORT at runtime; the default keeps local `docker run` working.
ENV PORT=10000
ENV NGINX_ENVSUBST_FILTER=PORT
EXPOSE 10000
