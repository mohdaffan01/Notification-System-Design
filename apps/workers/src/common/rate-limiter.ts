import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
  REDIS_KEYS,
  REDIS_TTL,
  type NotificationChannel,
  type NotificationPriority,
} from '@notification-system/shared';
import { env } from '../config/env.js';
import { redisClient } from '../config/redis.js';

export interface UserRateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  bypassed: boolean;
}
//per channel limit in a second (Throughput control)
const CHANNEL_PER_SECOND_LIMITS: Record<NotificationChannel, number> = {
  [NOTIFICATION_CHANNELS.EMAIL]: env.emailRateLimitPerSec, //8 msg/sec
  [NOTIFICATION_CHANNELS.SMS]: env.smsRateLimitPerSec, // 5 msg/sec
  [NOTIFICATION_CHANNELS.IN_APP]: env.inAppRateLimitPerSec, // 50 msg/sec
};

const USER_HOURLY_LIMITS: Record<NotificationChannel, number> = {//per user limit in an hour
  [NOTIFICATION_CHANNELS.EMAIL]: env.emailUserRateLimitPerHour,
  [NOTIFICATION_CHANNELS.SMS]: env.smsUserRateLimitPerHour,
  [NOTIFICATION_CHANNELS.IN_APP]: env.inAppUserRateLimitPerHour,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Check per-user hourly limit in Redis; HIGH priority alerts bypass spam caps
export async function checkUserRateLimit(
  userId: string,
  channel: NotificationChannel,
  priority: NotificationPriority,
): Promise<UserRateLimitResult> {
  const limit = USER_HOURLY_LIMITS[channel];

  if (priority === NOTIFICATION_PRIORITIES.HIGH) {
    return { allowed: true, count: 0, limit, bypassed: true };
  }

  if (redisClient.status !== 'ready') {
    return { allowed: true, count: 0, limit, bypassed: false };
  }

  try {
    const key = REDIS_KEYS.userRateLimit(userId, channel);
    const count = await redisClient.incr(key);

    // Ensure first increment always sets the 1-hour window TTL
    if (count === 1) {
      await redisClient.expire(key, REDIS_TTL.USER_RATE_LIMIT_SECONDS);
    }

    return {
      allowed: count <= limit,
      count,
      limit,
      bypassed: false,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown Redis error';
    console.warn(`[RateLimiter] User limit check failed (allowing): ${message}`);
    return { allowed: true, count: 0, limit, bypassed: false };
  }
}

// Throttle per-channel throughput (messages/sec) without dropping jobs
export async function waitForChannelRateSlot(
  channel: NotificationChannel,
): Promise<void> {
  const limitPerSec = CHANNEL_PER_SECOND_LIMITS[channel];
  if (limitPerSec <= 0 || redisClient.status !== 'ready') {
    return;
  }

  while (true) {
    try {
      const epochSecond = Math.floor(Date.now() / 1000);
      const key = REDIS_KEYS.channelRateLimit(channel, epochSecond);
      const count = await redisClient.incr(key);

      if (count === 1) {
        await redisClient.expire(key, REDIS_TTL.CHANNEL_RATE_LIMIT_SECONDS);
      }

      if (count <= limitPerSec) {
        return;
      }

      // Wait until the next 1-second window opens before trying again
      const waitMs = Math.max(25, 1000 - (Date.now() % 1000) + 10);
      await sleep(waitMs);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown Redis error';
      console.warn(`[RateLimiter] Channel throttle failed (continuing): ${message}`);
      return;
    }
  }
}
