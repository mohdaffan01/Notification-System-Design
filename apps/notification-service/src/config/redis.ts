import { Redis } from 'ioredis';
import { env } from './env.js';

export const redisClient = new Redis(env.redisUrl, {
  lazyConnect: true,
  maxRetriesPerRequest: 2,
  enableOfflineQueue: false,
});

redisClient.on('error', (err: Error) => {
  console.error('[Notification Service Redis] Error:', err.message);
});

export async function connectRedis(): Promise<void> {
  try {
    await redisClient.connect();
    console.log('Notification Service Redis connected successfully');
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown Redis error';
    console.warn(`[Notification Service Redis] Connection failed (degraded mode): ${message}`);
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient.status === 'end') return;
  try {
    await redisClient.quit();
  } catch {
    redisClient.disconnect();
  }
}