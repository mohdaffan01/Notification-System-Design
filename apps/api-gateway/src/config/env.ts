import dotenv from 'dotenv';
import path from 'node:path';
//load env file from root folder
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://localhost:27017/notification_system',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  kafkaBrokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
  kafkaClientId: process.env.KAFKA_CLIENT_ID ?? 'api-gateway',
  kafkaTopic: process.env.KAFKA_NOTIFICATION_TOPIC ?? 'notification-events',
};