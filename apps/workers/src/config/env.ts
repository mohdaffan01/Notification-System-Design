import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

export interface WorkerEnv {
  nodeEnv: string;
  mongodbUri: string;
  kafkaBrokers: string[];
  kafkaClientId: string;
  emailMode: 'smtp' | 'mock';
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
}

export const env: WorkerEnv = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  mongodbUri:
    process.env.MONGODB_URI ?? 'mongodb://localhost:27017/notification_system',
  kafkaBrokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
  kafkaClientId: process.env.KAFKA_WORKERS_CLIENT_ID ?? 'notification-workers',
  emailMode: process.env.EMAIL_MODE === 'smtp' ? 'smtp' : 'mock',
  smtpHost: process.env.SMTP_HOST ?? '',
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPass: process.env.SMTP_PASS ?? '',
  smtpFrom: process.env.SMTP_FROM ?? 'NotifyX <no-reply@notifyx.local>',
};