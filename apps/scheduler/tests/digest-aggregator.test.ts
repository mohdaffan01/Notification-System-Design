import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVENT_TYPES,
  NOTIFICATION_CATEGORIES,
  type DigestPendingItem,
} from '@notification-system/shared';
import {
  buildDigestSummary,
  flushPendingDigests,
} from '../src/services/digest.aggregator.js';
import { redisClient } from '../src/config/redis.js';

const originalStatus = Object.getOwnPropertyDescriptor(redisClient, 'status');

afterEach(() => {
  mock.restoreAll();
  if (originalStatus) {
    Object.defineProperty(redisClient, 'status', originalStatus);
  } else {
    delete (redisClient as unknown as Record<string, unknown>).status;
  }
});

describe('Scheduler Digest Aggregator', () => {
  it('buildDigestSummary() groups categories and formats singular/plural titles', () => {
    const singleItem: DigestPendingItem[] = [
      {
        eventId: 'evt_1',
        eventType: EVENT_TYPES.PROMOTIONAL_OFFER,
        category: NOTIFICATION_CATEGORIES.PROMOTIONAL,
        title: 'Flash Sale',
        body: '20% off today',
        createdAt: new Date().toISOString(),
      },
    ];
    const singleSummary = buildDigestSummary('Affan', singleItem);
    assert.equal(singleSummary.title, 'Your DNS Digest (1 update)');
    assert.ok(singleSummary.body.includes('Hi Affan'));
    assert.ok(singleSummary.body.includes('- PROMOTIONAL:PROMOTIONAL_OFFER: 1'));

    const twoItems: DigestPendingItem[] = [
      ...singleItem,
      {
        eventId: 'evt_2',
        eventType: EVENT_TYPES.PROMOTIONAL_OFFER,
        category: NOTIFICATION_CATEGORIES.PROMOTIONAL,
        title: 'Weekend Deal',
        body: 'Free shipping',
        createdAt: new Date().toISOString(),
      },
    ];
    const multiSummary = buildDigestSummary('Affan', twoItems);
    assert.equal(multiSummary.title, 'Your DNS Digest (2 updates)');
    assert.ok(multiSummary.body.includes('- PROMOTIONAL:PROMOTIONAL_OFFER: 2'));
  });

  it('flushPendingDigests() returns 0 when Redis is offline and cleans invalid userId keys', async () => {
    Object.defineProperty(redisClient, 'status', {
      value: 'wait',
      configurable: true,
    });
    assert.equal(await flushPendingDigests(), 0);

    Object.defineProperty(redisClient, 'status', {
      value: 'ready',
      configurable: true,
    });
    mock.method(redisClient, 'scan', async () => [
      '0',
      ['digest:pending:invalid-id'],
    ]);
    const delMock = mock.method(redisClient, 'del', async () => 1);

    const flushed = await flushPendingDigests();
    assert.equal(flushed, 0);
    assert.equal(delMock.mock.callCount(), 1);
  });
});
