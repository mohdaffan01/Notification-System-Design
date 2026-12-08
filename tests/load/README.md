# Load Tests (`tests/load`)

[k6](https://k6.io/) performance, load, and stress tests for NotifyX.

## Scripts

- `health-smoke.js` — Quick 15s smoke test on `GET /api/health` (5 VUs).
- `events-load.js` — Ramped load test on `POST /api/events` (up to 20 VUs) covering `USER_REGISTERED`, `ORDER_PLACED`, `PAYMENT_SUCCESSFUL`, and `PASSWORD_RESET`.
- `events-stress.js` — High-concurrency stress test on `POST /api/events` (up to 100 VUs).

## Prerequisites

1. Start Docker services (`docker compose up -d`).
2. Start `api-gateway` (`pnpm --filter @notification-system/api-gateway dev`).
3. Ensure `k6` is installed.

## Run

```bash
k6 run tests/load/health-smoke.js
k6 run tests/load/events-load.js
k6 run tests/load/events-stress.js
```

Custom base URL:

```bash
k6 run -e BASE_URL=http://localhost:3000 tests/load/events-load.js
```
