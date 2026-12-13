import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

export interface SchedulerEnv {
  nodeEnv: string;
  mongodbUri: string;
  redisUrl: string;
  kafkaBrokers: string[];
  kafkaClientId: string;
  // Aggregation interval in milliseconds (default 30s for dev/testing)
  digestIntervalMs: number;
}

export const env: SchedulerEnv = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  mongodbUri:
    process.env.MONGODB_URI ?? 'mongodb://localhost:27017/notification_system',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  kafkaBrokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
  kafkaClientId:
    process.env.KAFKA_SCHEDULER_CLIENT_ID ?? 'notification-scheduler',
  digestIntervalMs: Number(process.env.DIGEST_INTERVAL_MS ?? 30000),
};
