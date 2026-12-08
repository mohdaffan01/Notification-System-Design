/**
 * Unlike api-gateway, it does not have Express or app.listen(port) — it does not accept HTTP requests on any port. It is a background service (Kafka Consumer + Router) that runs continuously in the background and listens for events from Kafka.
 */

import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { connectKafka, disconnectKafka } from "./config/kafka.js";
import { startNotificationConsumer } from "./consumers/notification.consumer.js";
import { connectRedis, disconnectRedis } from "./config/redis.js";

//this is the main entry point of the notification-service     
async function bootstrap(): Promise<void> {
  await connectDatabase();
  await connectRedis();
  await connectKafka();
  await startNotificationConsumer();
}

//this function is graceful shutdown of the application
async function shutdown(signal: string): Promise<void> {
  console.log(`\nReceived ${signal}. Shutting down notification-service...`);
  await disconnectKafka();
  await disconnectRedis();
  await disconnectDatabase();
  process.exit(0);
}

//this function is handle the signal of the application
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

//this function is handle the signal of the application
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

//this function is start the application and handle the error
bootstrap().catch((error: unknown) => {
  console.error('Failed to start notification-service:', error);
  process.exit(1);
});
