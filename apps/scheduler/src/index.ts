import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import {
  connectSchedulerProducer,
  disconnectSchedulerProducer,
  ensureEmailLowTopicExists,
} from './config/kafka.js';
import { connectRedis, disconnectRedis } from './config/redis.js';
import { flushPendingDigests } from './services/digest.aggregator.js';

let digestTimer: ReturnType<typeof setInterval> | null = null;
let isFlushing = false;

async function runDigestCycle(): Promise<void> {
  if (isFlushing) return;
  isFlushing = true;

  try {
    await flushPendingDigests();
  } catch (error: unknown) {
    console.error('[Scheduler] Digest cycle failed:', error);
  } finally {
    isFlushing = false;
  }
}

async function bootstrap(): Promise<void> {
  await connectDatabase();
  await connectRedis();
  await ensureEmailLowTopicExists();
  await connectSchedulerProducer();

  // Trigger periodic digest aggregation based on configurable window
  digestTimer = setInterval(() => {
    void runDigestCycle();
  }, env.digestIntervalMs);

  console.log(
    `Notification Scheduler running (digestIntervalMs=${env.digestIntervalMs}ms)`,
  );
}

async function shutdown(signal: string): Promise<void> {
  console.log(`\nReceived ${signal}. Shutting down Notification Scheduler...`);
  if (digestTimer) {
    clearInterval(digestTimer);
    digestTimer = null;
  }
  await disconnectSchedulerProducer();
  await disconnectRedis();
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

bootstrap().catch((error: unknown) => {
  console.error('Failed to start Notification Scheduler:', error);
  process.exit(1);
});
