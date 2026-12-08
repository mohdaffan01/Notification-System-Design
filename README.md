# Notification System Design

An event-driven, multi-channel Notification System built as a TypeScript `pnpm` monorepo.

## Workspace Structure

- `apps/api-gateway` — HTTP API for ingesting notifications, managing preferences, and health checks.
- `apps/notification-service` — Core orchestration: Kafka consumers, routing, priority handling, preferences, and digest aggregation.
- `apps/workers` — Channel-specific delivery workers (`email`, `sms`, `whatsapp`).
- `apps/scheduler` — Scheduled jobs and digest triggers.
- `packages/shared` — Shared TypeScript types, constants, validation schemas, and utilities.
- `infrastructure/` — Docker, Kafka, Redis, and monitoring configurations.
- `tests/` — Integration and load tests.
- `docs/` — Architecture, requirements, database, Kafka, and API documentation.

## Getting Started

```bash
pnpm install
pnpm typecheck
```
