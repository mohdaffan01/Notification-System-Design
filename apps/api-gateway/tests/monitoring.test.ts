import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createLogger } from '@notification-system/shared';
import { calculatePartitionLag } from '../src/config/kafka.js';

afterEach(() => {
  mock.restoreAll();
});

describe('Structured Logger & Kafka Lag Calculation', () => {
  it('createLogger() emits valid JSON with service, level, message, and metadata', () => {
    const logged: string[] = [];
    mock.method(console, 'log', (msg: string) => {
      logged.push(msg);
    });

    const logger = createLogger('api-gateway');
    logger.info('Event published', { eventId: 'evt_42', eventType: 'ORDER_PLACED' });

    assert.equal(logged.length, 1);
    const parsed = JSON.parse(logged[0] ?? '{}') as Record<string, unknown>;
    assert.equal(parsed.level, 'INFO');
    assert.equal(parsed.service, 'api-gateway');
    assert.equal(parsed.message, 'Event published');
    assert.equal(parsed.eventId, 'evt_42');
    assert.equal(parsed.eventType, 'ORDER_PLACED');
    assert.ok(typeof parsed.timestamp === 'string');
  });

  it('calculatePartitionLag() handles committed offsets, uncommitted (-1), and clamping', () => {
    assert.equal(calculatePartitionLag('150', '120'), 30);
    assert.equal(calculatePartitionLag('15', '-1'), 15);
    assert.equal(calculatePartitionLag('50', '50'), 0);
    assert.equal(calculatePartitionLag('40', '55'), 0);
    assert.equal(calculatePartitionLag('0', '-1'), 0);
  });
});
