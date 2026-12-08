# Integration Tests (`tests/integration`)

End-to-end HTTP integration tests for NotifyX using Node's built-in test runner (`node:test`) and `fetch`.

## Prerequisites

1. Start infrastructure services:
   ```bash
   docker compose up -d
   ```
2. Start `api-gateway` (and optionally `notification-service`):
   ```bash
   pnpm --filter @notification-system/api-gateway dev
   ```

## Run

```bash
node --import tsx --test tests/integration/*.test.ts
```

Optional custom target URL:

```bash
BASE_URL=http://localhost:3000 node --import tsx --test tests/integration/*.test.ts
```
