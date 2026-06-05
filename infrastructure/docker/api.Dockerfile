# syntax=docker/dockerfile:1.7

FROM node:20-alpine AS deps
WORKDIR /workspace
ENV NODE_ENV=development

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/admin/package.json apps/admin/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN npm ci --workspace lifenest-api --include-workspace-root

FROM deps AS build
COPY apps/api apps/api
WORKDIR /workspace/apps/api
RUN npx prisma generate --schema src/database/prisma/schema.prisma
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /workspace/apps/api
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=deps /workspace/node_modules /workspace/node_modules
COPY --from=build /workspace/apps/api/package.json ./package.json
COPY --from=build /workspace/apps/api/dist ./dist
COPY --from=build /workspace/apps/api/src/database/prisma ./src/database/prisma

RUN chown -R node:node /workspace
USER node

FROM runtime AS api
EXPOSE 3000
CMD ["sh", "-lc", "node dist/runtime/prisma-runtime-check.js --service api && node dist/main.js"]

FROM runtime AS worker
EXPOSE 3001
CMD ["sh", "-lc", "node dist/runtime/prisma-runtime-check.js --service worker && node dist/modules/redis/worker-entrypoint.js"]

FROM build AS turbulence-runner
WORKDIR /workspace
RUN apk add --no-cache docker-cli docker-cli-compose
COPY . .
ENV NODE_ENV=development
CMD ["node", "scripts/run-production-turbulence-certification.mjs", "--mutate-infra", "--json", "artifacts/turbulence/g5b-certification-current.json"]
