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
RUN flutter build web --release \
    --dart-define=LIFENEST_ENV=production \
    --dart-define=LIFENEST_API_BASE_URL=${LIFENEST_API_BASE_URL}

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
