# Distributed Notification System

<p align="center">
  <strong>An asynchronous, event-driven, multi-channel notification backend built for reliability, priority routing, and horizontal scale.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Express-5.x-000000?logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/Apache%20Kafka-KRaft-231F20?logo=apachekafka&logoColor=white" alt="Apache Kafka" />
  <img src="https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Redis-7.x-DC382D?logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/pnpm-Workspace-F69220?logo=pnpm&logoColor=white" alt="pnpm" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker" />
</p>

---

**Distributed Notification System** decouples domain event ingestion from multi-channel notification delivery. Instead of calling SMTP servers or SMS gateways inside synchronous HTTP handlers, client services publish events to an **Express API Gateway**, which validates payloads with **Zod**, streams events into **Apache Kafka**, evaluates user preferences and **Redis** presence state in a dedicated routing service, and dispatches prioritized jobs to isolated **Email**, **SMS**, and **In-App** workers with full delivery tracking in **MongoDB**.

---

## Table of Contents

- [Key Features](#key-features)
- [System Architecture](#system-architecture)
- [Tech Stack](#tech-stack)
- [Monorepo Structure](#monorepo-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Kafka Topics & Priority Routing](#kafka-topics--priority-routing)
- [Testing & Quality Checks](#testing--quality-checks)
- [Contributing](#contributing)

---

## Key Features

- **Asynchronous Event Ingestion (`202 Accepted`):** Validates incoming domain events (`USER_REGISTERED`, `ORDER_PLACED`, `PAYMENT_SUCCESSFUL`, `PASSWORD_RESET`, `PROMOTIONAL_OFFER`) with Zod and publishes them to Kafka (`key: userId`) without blocking HTTP callers.
- **Smart Preference & Eligibility Engine:** Enforces per-channel toggles (`emailEnabled`, `smsEnabled`, `inAppEnabled`), category preferences (`TRANSACTIONAL` vs. `PROMOTIONAL`), global mute (`isMuted`), and IANA-timezone-aware delivery windows (`preferredTime`).
- **Redis Online Presence Awareness:** Tracks active sessions via `user:online:{userId}` keys (`300s` TTL) using heartbeat and explicit offline endpoints so `IN_APP` and fallback channels are evaluated intelligently.
- **9 Per-Channel Priority Queues:** Routes jobs into `HIGH`, `MEDIUM`, and `LOW` topics per channel (`notification-<channel>-<priority>`). Workers use KafkaJS `pause()` / `resume()` preemption so `HIGH`-priority traffic (e.g., `PASSWORD_RESET`, `PAYMENT_SUCCESSFUL`) is delivered ahead of `MEDIUM` and `LOW` backlogs.
- **Isolated Channel Workers:**
  - **Email Worker:** Delivers via Nodemailer in `mock` (logged preview) or `smtp` mode.
  - **SMS Worker:** Simulated SMS gateway delivery with provider metadata tracking.
  - **In-App Worker:** Persists unread in-app notifications (`isRead: false`) in MongoDB.
- **Idempotency & Full Audit Trail:** Prevents duplicate deliveries via a unique `{ eventId, channel }` MongoDB index and logs lifecycle transitions (`PENDING` → `PROCESSING` → `SENT` / `FAILED` / `SKIPPED`) in `notification_history`.
- **Dead Letter Queue (DLQ):** Captures malformed payloads and unroutable events in `notification-dlq` instead of crashing consumer loops.

---

## System Architecture

```text
┌───────────────────────────┐
│  Client App / E-Commerce  │
└─────────────┬─────────────┘
              │  POST /api/events
              ▼
┌───────────────────────────┐
│   API Gateway (Express)   │  ── Zod validation + UUID eventId -> 202 Accepted
└─────────────┬─────────────┘
              │  Publish (key: userId)
              ▼
┌───────────────────────────┐
│ Kafka: notification-events│
└─────────────┬─────────────┘
              │  Consume
              ▼
┌───────────────────────────┐       ┌──────────────────────────────────┐
│   Notification Service    │◄─────►│ MongoDB (users, preferences,     │
│    (Router Consumer)      │       │ notifications, history)          │
└──────┬──────────────┬─────┘       └──────────────────────────────────┘
       │              │
       │              └────────────►┌──────────────────────────────────┐
       │                            │ Redis (user:online:{userId} TTL) │
       │                            └──────────────────────────────────┘
       │
       ├──► Malformed / Unroutable ──► Kafka: notification-dlq
       │
       │  Route by Channel & Priority (HIGH / MEDIUM / LOW)
       ├──────────────────────────┬──────────────────────────┐
       ▼                          ▼                          ▼
┌───────────────────┐    ┌───────────────────┐    ┌───────────────────┐
│ Kafka:            │    │ Kafka:            │    │ Kafka:            │
│ notification-     │    │ notification-     │    │ notification-     │
│ email-{high|med|  │    │ sms-{high|med|    │    │ inapp-{high|med|  │
│ low}              │    │ low}              │    │ low}              │
└─────────┬─────────┘    └─────────┬─────────┘    └─────────┬─────────┘
          ▼                        ▼                        ▼
┌───────────────────┐    ┌───────────────────┐    ┌───────────────────┐
│   Email Worker    │    │    SMS Worker     │    │   In-App Worker   │
│ (Nodemailer/Mock) │    │   (Simulated)     │    │  (MongoDB Read)   │
└─────────┬─────────┘    └─────────┬─────────┘    └─────────┬─────────┘
          └────────────────────────┼────────────────────────┘
                                   ▼
                Update MongoDB: PROCESSING -> SENT / FAILED
                Append audit entry to notification_history
```

### Services Overview

| Workspace                   | Package Name                                | Responsibility                                                                                                                                    |
| --------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api-gateway`          | `@notification-system/api-gateway`          | Express REST API for event ingestion, user/preference management, presence heartbeats, delivery stats, and health checks.                         |
| `apps/notification-service` | `@notification-system/notification-service` | Kafka consumer that enriches events with user/preference/presence checks, enforces idempotency, and routes to priority topics or DLQ.             |
| `apps/workers`              | `@notification-system/workers`              | Priority-aware channel consumers (`EmailWorker`, `SmsWorker`, `InAppWorker`) that execute delivery and persist provider responses and audit logs. |
| `apps/scheduler`            | `@notification-system/scheduler`            | Scheduled job service for digest aggregation and background tasks.                                                                                |
| `packages/shared`           | `@notification-system/shared`               | Shared TypeScript types, event/topic/Redis constants, priority mappings, and contracts across all apps.                                           |

---

## Tech Stack

| Layer                  | Technology                    | Role                                                                        |
| ---------------------- | ----------------------------- | --------------------------------------------------------------------------- |
| **Language & Runtime** | TypeScript 5.7, Node.js (ESM) | Strict type safety across services (`strict: true`, `NodeNext`)             |
| **HTTP API**           | Express 5, Zod                | REST endpoints, schema validation, central error handling                   |
| **Event Streaming**    | Apache Kafka (KRaft), KafkaJS | Durable partitioned event ingestion, 9 priority channel topics, DLQ         |
| **Primary Database**   | MongoDB, Mongoose             | Persistent storage for users, preferences, notifications, and audit history |
| **Ephemeral State**    | Redis 7, ioredis              | Sub-millisecond online presence TTLs and ephemeral state                    |
| **Email Transport**    | Nodemailer                    | SMTP delivery and `mock` mode for local development                         |
| **Containerization**   | Docker, Docker Compose        | Local Kafka (KRaft) & Redis infrastructure + service container builds       |
| **Testing**            | `node:test`, ESLint, Prettier | Integration tests, linting, and code formatting                             |

---

## Monorepo Structure

```text
.
├── apps/
│   ├── api-gateway/              # REST API + Kafka event producer
│   ├── notification-service/     # Kafka consumer, preference/presence checks, priority router
│   ├── scheduler/                # Digest & scheduled jobs service
│   └── workers/                  # Email, SMS, and In-App priority workers
├── packages/
│   └── shared/                   # Shared types, constants, Kafka topic & Redis key helpers
├── tests/
│   └── integration/              # Node built-in HTTP integration tests
├── Dockerfile                    # Multi-service container build
├── docker-compose.yml            # Kafka (KRaft), Redis, API Gateway & Notification Service
├── eslint.config.mjs             # Root ESLint configuration
├── package.json                  # Workspace scripts & shared devDependencies
├── pnpm-workspace.yaml           # pnpm monorepo definition
└── tsconfig.base.json            # Shared strict TypeScript config
```

---

## Prerequisites

- **Node.js** `>= 22`
- **pnpm** `10.x` (`corepack enable && corepack prepare pnpm@10.0.0 --activate`)
- **Docker & Docker Compose** (for Kafka in KRaft mode and Redis)
- **MongoDB** running locally on `localhost:27017` (note: `docker-compose.yml` expects MongoDB on the host via `host.docker.internal:27017`)

---

## Getting Started

### 1. Clone and Install Dependencies

```bash
git clone https://github.com/mohdaffan01/Notification-System-Design.git
cd Notification-System-Design
pnpm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` at the repository root:

```bash
cp .env.example .env
```

Ensure MongoDB is running on `mongodb://localhost:27017/notification_system` (or update `MONGODB_URI` in `.env`).

### 3. Build the Shared Package

All apps consume `@notification-system/shared`, so build it first:

```bash
pnpm --filter @notification-system/shared build
```

### 4. Start Infrastructure & Services

**Option A — Run Infrastructure in Docker, Apps Locally (Recommended for Development):**

```bash
# Start Redis and Kafka (KRaft)
docker compose up -d redis kafka

# Run services in watch mode (separate terminals or parallel)
pnpm --filter @notification-system/api-gateway dev
pnpm --filter @notification-system/notification-service dev
pnpm --filter @notification-system/workers dev
```

Or launch all workspace dev watchers together:

```bash
pnpm dev
```

**Option B — Run Docker Compose Stack + Local Workers:**

> Note: `docker-compose.yml` currently runs `redis`, `kafka`, `api-gateway`, and `notification-service`. Start `apps/workers` locally so channel jobs are consumed.

```bash
docker compose up -d --build
pnpm --filter @notification-system/workers dev
```

### 5. Verify Health

```bash
curl http://localhost:3000/api/health
```

Expected response:

```json
{
  "success": true,
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-12-11T18:00:00.000Z"
}
```

---

## Environment Variables

Configure these in the root `.env` file:

| Variable                       | Default                                         | Used By                  | Description                                               |
| ------------------------------ | ----------------------------------------------- | ------------------------ | --------------------------------------------------------- |
| `NODE_ENV`                     | `development`                                   | All services             | Runtime environment                                       |
| `PORT`                         | `3000`                                          | `api-gateway`            | HTTP server port                                          |
| `MONGODB_URI`                  | `mongodb://localhost:27017/notification_system` | Gateway, Router, Workers | MongoDB connection string                                 |
| `REDIS_URL`                    | `redis://localhost:6379`                        | Gateway, Router          | Redis connection URL                                      |
| `KAFKA_BROKERS`                | `localhost:9092`                                | Gateway, Router, Workers | Comma-separated Kafka brokers                             |
| `KAFKA_CLIENT_ID`              | `api-gateway`                                   | `api-gateway`            | Kafka producer client ID                                  |
| `KAFKA_NOTIFICATION_TOPIC`     | `notification-events`                           | Gateway, Router          | Main ingestion Kafka topic                                |
| `KAFKA_NOTIFICATION_CLIENT_ID` | `notification-service`                          | `notification-service`   | Router Kafka client ID                                    |
| `KAFKA_NOTIFICATION_GROUP_ID`  | `notification-router-group`                     | `notification-service`   | Router Kafka consumer group                               |
| `KAFKA_WORKERS_CLIENT_ID`      | `notification-workers`                          | `workers`                | Workers Kafka client ID                                   |
| `EMAIL_MODE`                   | `mock`                                          | `workers`                | `mock` (logs email) or `smtp` (real Nodemailer transport) |
| `SMTP_HOST`                    | `""`                                            | `workers`                | SMTP host when `EMAIL_MODE=smtp`                          |
| `SMTP_PORT`                    | `587`                                           | `workers`                | SMTP port when `EMAIL_MODE=smtp`                          |
| `SMTP_USER`                    | `""`                                            | `workers`                | SMTP username                                             |
| `SMTP_PASS`                    | `""`                                            | `workers`                | SMTP password                                             |
| `SMTP_FROM`                    | _(configurable)_                                | `workers`                | Default sender address                                    |

---

## API Reference

All endpoints are prefixed with `/api` and return a consistent JSON envelope (`{ "success": true|false, "message": "...", "data": ... }`).

### Endpoints

| Method  | Endpoint                       | Description                                                                  |
| ------- | ------------------------------ | ---------------------------------------------------------------------------- |
| `GET`   | `/api/health`                  | Service and MongoDB connectivity check                                       |
| `POST`  | `/api/events`                  | Validate and publish a notification event to Kafka (`202 Accepted`)          |
| `POST`  | `/api/users`                   | Create a user with default notification preferences (`201 Created`)          |
| `GET`   | `/api/users/:id`               | Fetch user profile and notification preferences                              |
| `GET`   | `/api/users/:id/preferences`   | Get notification preferences for a user                                      |
| `PATCH` | `/api/users/:id/preferences`   | Update channels, categories, mute, digest, or preferred delivery hours       |
| `POST`  | `/api/users/:id/heartbeat`     | Mark user online in Redis (`user:online:{userId}`, 300s TTL)                 |
| `POST`  | `/api/users/:id/offline`       | Remove user online presence key from Redis                                   |
| `GET`   | `/api/users/:id/status`        | Check user's current online/offline status                                   |
| `GET`   | `/api/notifications/stats`     | Aggregated delivery counts by status, channel, and priority                  |
| `GET`   | `/api/notifications/:id`       | Get a single notification with its `notification_history` audit trail        |
| `GET`   | `/api/users/:id/notifications` | Paginated user notifications (`?status=&channel=&priority=&page=1&limit=20`) |

### End-to-End Walkthrough (`curl`)

**1. Create a user:**

```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Alice",
    "email": "alice@example.com",
    "phone": "+14155552671"
  }'
```

**2. Send an online heartbeat (optional, for `IN_APP` routing):**

```bash
curl -X POST http://localhost:3000/api/users/<USER_ID>/heartbeat
```

**3. Update user preferences (optional):**

```bash
curl -X PATCH http://localhost:3000/api/users/<USER_ID>/preferences \
  -H "Content-Type: application/json" \
  -d '{
    "smsEnabled": true,
    "preferredTime": {
      "enabled": true,
      "startTime": "09:00",
      "endTime": "21:00",
      "timezone": "Asia/Kolkata"
    }
  }'
```

**4. Publish a notification event:**

```bash
curl -X POST http://localhost:3000/api/events \
  -H "Content-Type: application/json" \
  -d '{
    "type": "ORDER_PLACED",
    "payload": {
      "userId": "<USER_ID>",
      "orderId": "ORD-10042",
      "amount": 149.99
    }
  }'
```

**5. Inspect user notifications and system stats:**

```bash
curl "http://localhost:3000/api/users/<USER_ID>/notifications?page=1&limit=10"
curl http://localhost:3000/api/notifications/stats
```

---

## Kafka Topics & Priority Routing

The routing service fans out events from the ingestion topic into **9 per-channel priority topics** so slow or high-volume `LOW`/`MEDIUM` traffic never blocks urgent transactional alerts:

| Event Type           | Category        | Priority | Candidate Channels                        |
| -------------------- | --------------- | -------- | ----------------------------------------- |
| `PASSWORD_RESET`     | `TRANSACTIONAL` | `HIGH`   | `EMAIL`, `SMS` _(if phone set)_           |
| `PAYMENT_SUCCESSFUL` | `TRANSACTIONAL` | `HIGH`   | `EMAIL`, `SMS` _(if phone set)_, `IN_APP` |
| `ORDER_PLACED`       | `TRANSACTIONAL` | `MEDIUM` | `EMAIL`, `SMS` _(if phone set)_, `IN_APP` |
| `USER_REGISTERED`    | `TRANSACTIONAL` | `MEDIUM` | `EMAIL`, `IN_APP`                         |
| `PROMOTIONAL_OFFER`  | `PROMOTIONAL`   | `LOW`    | `EMAIL`, `IN_APP`                         |

### Kafka Topic Inventory

- **Ingestion:** `notification-events`
- **Email Priority Queues:** `notification-email-high`, `notification-email-medium`, `notification-email-low`
- **SMS Priority Queues:** `notification-sms-high`, `notification-sms-medium`, `notification-sms-low`
- **In-App Priority Queues:** `notification-inapp-high`, `notification-inapp-medium`, `notification-inapp-low`
- **Dead Letter Queue:** `notification-dlq`

---

## Testing & Quality Checks

### Static Analysis & Build

```bash
pnpm typecheck     # TypeScript check across all workspaces
pnpm lint          # ESLint across the repository
pnpm format:check  # Prettier formatting check
pnpm build         # Compile all packages and apps
```

### Integration Tests

Uses Node's built-in test runner (`node:test`). Requires infrastructure and `api-gateway` running:

```bash
node --import tsx --test tests/integration/*.test.ts
```

---

## Contributing

1. Fork the repository and create a feature branch from `main`.
2. Follow [Conventional Commits](https://www.conventionalcommits.org/) (e.g., `feat(workers): add retry backoff`).
3. Ensure `pnpm typecheck`, `pnpm lint`, and `pnpm format:check` pass before opening a pull request.
