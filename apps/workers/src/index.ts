import { connectDatabase, disconnectDatabase } from './config/database.js';
import {
  connectWorkerProducer,
  disconnectWorkerProducer,
  ensureChannelTopicsExist,
} from './config/kafka.js';
import { connectRedis, disconnectRedis } from './config/redis.js';
import type { WorkerHandle } from './common/worker.runner.js';
import { startEmailWorker } from './email/email.worker.js';
import { startInAppWorker } from './inapp/inapp.worker.js';
import { startSmsWorker } from './sms/sms.worker.js';

let activeWorkers: WorkerHandle[] = [];

async function bootstrap(): Promise<void> {
  await connectDatabase();
  await connectRedis();
  await ensureChannelTopicsExist();
  await connectWorkerProducer();

  activeWorkers = await Promise.all([
    startEmailWorker(),
    startSmsWorker(),
    startInAppWorker(),
  ]);

  console.log('All channel workers (Email, SMS, In-App) are running');
}

async function shutdown(signal: string): Promise<void> {
  console.log(`\nReceived ${signal}. Shutting down channel workers...`);
  await Promise.all(activeWorkers.map((worker) => worker.stop()));
  await disconnectWorkerProducer();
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
  console.error('Failed to start channel workers:', error);
  process.exit(1);
});
