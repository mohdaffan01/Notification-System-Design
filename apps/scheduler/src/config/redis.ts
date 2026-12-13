import { Redis } from 'ioredis';
import { env } from './env.js';

// Shared Redis client for reading and draining digest:pending:{userId} lists
export const redisClient = new Redis(env.redisUrl, {
  lazyConnect: true,
  maxRetriesPerRequest: 2,
  enableOfflineQueue: false,
});

redisClient.on('error', (err: Error) => {
  console.error('[Scheduler Redis] Error:', err.message);
});

export async function connectRedis(): Promise<void> {
  try {
    await redisClient.connect();
    console.log('[Scheduler Redis] Connected successfully');
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown Redis error';
    console.warn(`[Scheduler Redis] Connection failed (degraded mode): ${message}`);
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient.status === 'end') return;
  try {
    await redisClient.quit();
    console.log('[Scheduler Redis] Disconnected');
  } catch {
    redisClient.disconnect();
  }
}
