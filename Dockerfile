# Stage 1: Build TypeScript workspace packages
FROM node:22-alpine AS builder

WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.0.0 --activate

# Install all dependencies first so source edits reuse this layer
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api-gateway/package.json apps/api-gateway/
COPY apps/notification-service/package.json apps/notification-service/
COPY apps/workers/package.json apps/workers/
COPY apps/scheduler/package.json apps/scheduler/

RUN pnpm install --frozen-lockfile

COPY packages/shared packages/shared
COPY apps/api-gateway apps/api-gateway
COPY apps/notification-service apps/notification-service
COPY apps/workers apps/workers
COPY apps/scheduler apps/scheduler

RUN pnpm -r build

# Stage 2: Minimal production runtime (no TypeScript/devDeps/source files)
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

RUN corepack enable && corepack prepare pnpm@10.0.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api-gateway/package.json apps/api-gateway/
COPY apps/notification-service/package.json apps/notification-service/
COPY apps/workers/package.json apps/workers/
COPY apps/scheduler/package.json apps/scheduler/

RUN pnpm install --prod --frozen-lockfile --ignore-scripts \
  && pnpm store prune

COPY --from=builder /app/packages/shared/dist packages/shared/dist
COPY --from=builder /app/apps/api-gateway/dist apps/api-gateway/dist
COPY --from=builder /app/apps/notification-service/dist apps/notification-service/dist
COPY --from=builder /app/apps/workers/dist apps/workers/dist
COPY --from=builder /app/apps/scheduler/dist apps/scheduler/dist

USER node
