import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  mongodbUri:
    process.env.MONGODB_URI ?? 'mongodb://localhost:27017/notification_system',
    redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  kafkaBrokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
  kafkaClientId:
    process.env.KAFKA_NOTIFICATION_CLIENT_ID ?? 'notification-service',
  kafkaGroupId:
    process.env.KAFKA_NOTIFICATION_GROUP_ID ?? 'notification-router-group',
  kafkaTopic: process.env.KAFKA_NOTIFICATION_TOPIC ?? 'notification-events',
};