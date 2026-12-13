import { Redis } from 'ioredis';
import { env } from './env.js';

// Shared Redis client for worker rate-limit counters (degrades gracefully if offline)
export const redisClient = new Redis(env.redisUrl, {
  lazyConnect: true,
  maxRetriesPerRequest: 2,
  enableOfflineQueue: false,
});

redisClient.on('error', (err: Error) => {
  console.error('[Workers Redis] Error:', err.message);
});

export async function connectRedis(): Promise<void> {
  try {
    await redisClient.connect();
    console.log('[Workers Redis] Connected successfully');
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown Redis error';
    console.warn(`[Workers Redis] Connection failed (degraded mode): ${message}`);
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient.status === 'end') return;
  try {
    await redisClient.quit();
    console.log('[Workers Redis] Disconnected');
  } catch {
    redisClient.disconnect();
  }
}
