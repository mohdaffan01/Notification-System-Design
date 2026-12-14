import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
  REDIS_TTL,
} from '@notification-system/shared';
import {
  checkUserRateLimit,
  waitForChannelRateSlot,
} from '../src/common/rate-limiter.js';
import { redisClient } from '../src/config/redis.js';

const originalStatusDescriptor = Object.getOwnPropertyDescriptor(
  redisClient,
  'status',
);

function setRedisStatus(status: string): void {
  Object.defineProperty(redisClient, 'status', {
    value: status,
    configurable: true,
  });
}

afterEach(() => {
  mock.restoreAll();
  if (originalStatusDescriptor) {
    Object.defineProperty(redisClient, 'status', originalStatusDescriptor);
  } else {
    delete (redisClient as unknown as Record<string, unknown>).status;
  }
});

describe('Worker Rate Limiter (rate-limiter.ts)', () => {
  describe('checkUserRateLimit()', () => {
    it('bypasses hourly limit for HIGH priority alerts without hitting Redis', async () => {
      setRedisStatus('ready');
      const incrMock = mock.method(redisClient, 'incr', async () => 999);

      const result = await checkUserRateLimit(
        'user_101',
        NOTIFICATION_CHANNELS.EMAIL,
        NOTIFICATION_PRIORITIES.HIGH,
      );

      assert.equal(result.allowed, true);
      assert.equal(result.bypassed, true);
      assert.equal(incrMock.mock.callCount(), 0);
    });

    it('sets 1-hour TTL on first increment and allows within limit', async () => {
      setRedisStatus('ready');
      const incrMock = mock.method(redisClient, 'incr', async () => 1);
      const expireMock = mock.method(redisClient, 'expire', async () => 1);

      const result = await checkUserRateLimit(
        'user_101',
        NOTIFICATION_CHANNELS.EMAIL,
        NOTIFICATION_PRIORITIES.MEDIUM,
      );

      assert.deepEqual(result, {
        allowed: true,
        count: 1,
        limit: 20,
        bypassed: false,
      });
      assert.equal(incrMock.mock.callCount(), 1);
      assert.equal(expireMock.mock.callCount(), 1);
      assert.equal(
        expireMock.mock.calls[0]?.arguments[1],
        REDIS_TTL.USER_RATE_LIMIT_SECONDS,
      );
    });

    it('blocks when hourly count exceeds user channel limit', async () => {
      setRedisStatus('ready');
      mock.method(redisClient, 'incr', async () => 21);
      const expireMock = mock.method(redisClient, 'expire', async () => 1);

      const result = await checkUserRateLimit(
        'user_101',
        NOTIFICATION_CHANNELS.EMAIL,
        NOTIFICATION_PRIORITIES.LOW,
      );

      assert.equal(result.allowed, false);
      assert.equal(result.count, 21);
      assert.equal(result.limit, 20);
      assert.equal(result.bypassed, false);
      assert.equal(expireMock.mock.callCount(), 0);
    });

    it('fails open when Redis is not ready or throws an error', async () => {
      setRedisStatus('wait');
      const offlineResult = await checkUserRateLimit(
        'user_101',
        NOTIFICATION_CHANNELS.SMS,
        NOTIFICATION_PRIORITIES.MEDIUM,
      );
      assert.equal(offlineResult.allowed, true);
      assert.equal(offlineResult.bypassed, false);

      setRedisStatus('ready');
      mock.method(redisClient, 'incr', async () => {
        throw new Error('Redis timeout');
      });

      const errorResult = await checkUserRateLimit(
        'user_101',
        NOTIFICATION_CHANNELS.SMS,
        NOTIFICATION_PRIORITIES.MEDIUM,
      );
      assert.equal(errorResult.allowed, true);
      assert.equal(errorResult.bypassed, false);
    });
  });

  describe('waitForChannelRateSlot()', () => {
    it('returns immediately when Redis is not ready', async () => {
      setRedisStatus('wait');
      const incrMock = mock.method(redisClient, 'incr', async () => 1);

      await waitForChannelRateSlot(NOTIFICATION_CHANNELS.EMAIL);
      assert.equal(incrMock.mock.callCount(), 0);
    });

    it('waits until the next 1-second window when current bucket is full', async () => {
      setRedisStatus('ready');

      let nowCall = 0;
      const timestamps = [
        1700000000990,
        1700000000990,
        1700000001020,
      ];
      mock.method(Date, 'now', () => {
        const idx = Math.min(nowCall, timestamps.length - 1);
        nowCall += 1;
        return timestamps[idx] ?? 1700000001020;
      });

      const keysSeen: string[] = [];
      let incrCall = 0;
      mock.method(redisClient, 'incr', async (key: string) => {
        keysSeen.push(key);
        incrCall += 1;
        return incrCall === 1 ? 9 : 1;
      });
      const expireMock = mock.method(redisClient, 'expire', async () => 1);

      await waitForChannelRateSlot(NOTIFICATION_CHANNELS.EMAIL);

      assert.equal(keysSeen.length, 2);
      assert.equal(keysSeen[0], 'ratelimit:channel:EMAIL:1700000000');
      assert.equal(keysSeen[1], 'ratelimit:channel:EMAIL:1700000001');
      assert.equal(expireMock.mock.callCount(), 1);
      assert.equal(
        expireMock.mock.calls[0]?.arguments[1],
        REDIS_TTL.CHANNEL_RATE_LIMIT_SECONDS,
      );
    });
  });
});
