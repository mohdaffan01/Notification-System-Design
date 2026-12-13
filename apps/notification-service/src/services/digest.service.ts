import {
  REDIS_KEYS,
  REDIS_TTL,
  type DigestPendingItem,
} from '@notification-system/shared';
import { redisClient } from '../config/redis.js';

// Buffer a LOW-priority alert into the user's Redis digest list (returns false if Redis is unavailable)
export async function pushPendingDigestItem(
  userId: string,
  item: DigestPendingItem,
): Promise<boolean> {
  if (redisClient.status !== 'ready') {
    return false;
  }

  try {
    const key = REDIS_KEYS.digestPending(userId);
    await redisClient.rpush(key, JSON.stringify(item));
    // Ensure pending digest buffer always has a 24h TTL
    await redisClient.expire(key, REDIS_TTL.DIGEST_PENDING_SECONDS);
    return true;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown Redis error';
    console.warn(
      `[Digest] Failed to buffer item for user ${userId} (falling back to immediate send): ${message}`,
    );
    return false;
  }
}
