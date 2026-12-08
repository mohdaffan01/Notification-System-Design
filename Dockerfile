FROM node:22-alpine

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.0.0 --activate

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

RUN pnpm --filter @notification-system/shared build \
  && pnpm --filter @notification-system/api-gateway build \
  && pnpm --filter @notification-system/notification-service build
