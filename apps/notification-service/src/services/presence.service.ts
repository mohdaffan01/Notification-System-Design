import { REDIS_KEYS } from '@notification-system/shared';
import { redisClient } from '../config/redis.js';

export async function isUserOnline(userId: string): Promise<boolean> {
  try {
    const exists = await redisClient.exists(REDIS_KEYS.userOnline(userId));
    return exists === 1;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown Redis error';
    console.warn(
      `[Presence] Redis lookup failed for user ${userId}, assuming offline: ${message}`,
    );
    return false;
  }
}