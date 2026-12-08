import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';

interface HealthResponse {
  success: boolean;
  status: string;
  database: string;
  timestamp: string;
}

interface EventPayloadResponse {
  success: boolean;
  message: string;
  event?: {
    eventId: string;
    type: string;
    timestamp: string;
    payload: Record<string, unknown>;
  };
}

interface ErrorResponse {
  success: boolean;
  message: string;
}

const SUPPORTED_EVENT_TYPES = [
  'USER_REGISTERED',
  'ORDER_PLACED',
  'PAYMENT_SUCCESSFUL',
  'PASSWORD_RESET',
] as const;

describe('API Gateway Integration Tests', () => {
  before(async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      assert.equal(
        res.ok,
        true,
        `Expected ${BASE_URL}/api/health to be reachable, got status ${res.status}`,
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(
        `API Gateway is not reachable at ${BASE_URL}. Start Docker (MongoDB/Kafka) and api-gateway before running integration tests. (${reason})`,
      );
    }
  });

  describe('GET /api/health', () => {
    it('returns 200 OK with health status and database state', async () => {
      const response = await fetch(`${BASE_URL}/api/health`);
      assert.equal(response.status, 200);

      const body = (await response.json()) as HealthResponse;
      assert.equal(body.success, true);
      assert.equal(body.status, 'ok');
      assert.ok(
        body.database === 'connected' || body.database === 'disconnected',
        `Unexpected database state: ${body.database}`,
      );
      assert.ok(!Number.isNaN(Date.parse(body.timestamp)), 'timestamp must be a valid ISO date');
    });
  });

  describe('POST /api/events', () => {
    for (const eventType of SUPPORTED_EVENT_TYPES) {
      it(`accepts valid ${eventType} event and returns 202 Accepted`, async () => {
        const userId = crypto.randomBytes(12).toString('hex');
        const requestBody = {
          type: eventType,
          payload: {
            userId,
            source: 'integration-test',
          },
        };

        const response = await fetch(`${BASE_URL}/api/events`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        });

        assert.equal(response.status, 202);

        const body = (await response.json()) as EventPayloadResponse;
        assert.equal(body.success, true);
        assert.equal(body.message, 'Event published to Kafka');
        assert.ok(body.event, 'Expected event object in response');
        assert.equal(body.event.type, eventType);
        assert.equal(body.event.payload.userId, userId);
        assert.ok(body.event.eventId.length > 0, 'eventId should be generated');
        assert.ok(
          !Number.isNaN(Date.parse(body.event.timestamp)),
          'event.timestamp must be a valid ISO date',
        );
      });
    }

    it('rejects an unsupported event type', async () => {
      const response = await fetch(`${BASE_URL}/api/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'UNKNOWN_EVENT',
          payload: { userId: '123' },
        }),
      });

      assert.ok(response.status >= 400, `Expected 4xx/5xx status, got ${response.status}`);
      const body = (await response.json()) as ErrorResponse;
      assert.equal(body.success, false);
      assert.equal(typeof body.message, 'string');
    });

    it('rejects a request missing payload', async () => {
      const response = await fetch(`${BASE_URL}/api/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'USER_REGISTERED',
        }),
      });

      assert.ok(response.status >= 400, `Expected 4xx/5xx status, got ${response.status}`);
      const body = (await response.json()) as ErrorResponse;
      assert.equal(body.success, false);
    });

    it('rejects a request with a non-object payload', async () => {
      const response = await fetch(`${BASE_URL}/api/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'ORDER_PLACED',
          payload: 'invalid-string-payload',
        }),
      });

      assert.ok(response.status >= 400, `Expected 4xx/5xx status, got ${response.status}`);
      const body = (await response.json()) as ErrorResponse;
      assert.equal(body.success, false);
    });

    it('rejects an empty JSON body', async () => {
      const response = await fetch(`${BASE_URL}/api/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      assert.ok(response.status >= 400, `Expected 4xx/5xx status, got ${response.status}`);
      const body = (await response.json()) as ErrorResponse;
      assert.equal(body.success, false);
    });
  });
});
