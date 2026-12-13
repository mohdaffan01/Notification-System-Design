import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

export interface WorkerEnv {
  nodeEnv: string;
  mongodbUri: string;
  redisUrl: string;
  kafkaBrokers: string[];
  kafkaClientId: string;
  emailMode: 'smtp' | 'mock';
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  // Retry & timeout guards for transient provider failures
  deliveryTimeoutMs: number;
  maxRetries: number;
  retryBaseDelayMs: number;
  // Per-channel throughput caps (messages/sec) to protect downstream providers
  emailRateLimitPerSec: number;
  smsRateLimitPerSec: number;
  inAppRateLimitPerSec: number;
  // Per-user hourly limits (messages/hour) to prevent user spam
  emailUserRateLimitPerHour: number;
  smsUserRateLimitPerHour: number;
  inAppUserRateLimitPerHour: number;
  // Testing flag to simulate SMS provider failures for retry/DLQ verification
  simulateSmsFail: boolean;
}

export const env: WorkerEnv = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  mongodbUri:
    process.env.MONGODB_URI ?? 'mongodb://localhost:27017/notification_system',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  kafkaBrokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
  kafkaClientId: process.env.KAFKA_WORKERS_CLIENT_ID ?? 'notification-workers',
  emailMode: process.env.EMAIL_MODE === 'smtp' ? 'smtp' : 'mock',
  smtpHost: process.env.SMTP_HOST ?? '',
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPass: process.env.SMTP_PASS ?? '',
  smtpFrom: process.env.SMTP_FROM ?? 'NotifyX <no-reply@notifyx.local>',
  deliveryTimeoutMs: Number(process.env.WORKER_DELIVERY_TIMEOUT_MS ?? 5000),
  maxRetries: Number(process.env.WORKER_MAX_RETRIES ?? 3),
  retryBaseDelayMs: Number(process.env.WORKER_RETRY_BASE_DELAY_MS ?? 1000),
  emailRateLimitPerSec: Number(process.env.EMAIL_RATE_LIMIT_PER_SEC ?? 8),
  smsRateLimitPerSec: Number(process.env.SMS_RATE_LIMIT_PER_SEC ?? 5),
  inAppRateLimitPerSec: Number(process.env.INAPP_RATE_LIMIT_PER_SEC ?? 50),
  emailUserRateLimitPerHour: Number(
    process.env.EMAIL_USER_RATE_LIMIT_PER_HOUR ?? 20,
  ),
  smsUserRateLimitPerHour: Number(
    process.env.SMS_USER_RATE_LIMIT_PER_HOUR ?? 5,
  ),
  inAppUserRateLimitPerHour: Number(
    process.env.INAPP_USER_RATE_LIMIT_PER_HOUR ?? 50,
  ),
  simulateSmsFail: process.env.SIMULATE_SMS_FAIL === 'true',
};