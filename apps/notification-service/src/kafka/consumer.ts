import type { Consumer } from 'kafkajs';
import { env } from '../config/env.js';
import { kafka } from './client.js';

const consumer: Consumer = kafka.consumer({
  groupId: env.kafkaGroupId,
});

export async function connectConsumer(): Promise<void> {
  await consumer.connect();
  console.log('[Kafka Consumer] Connected');
}

export async function disconnectConsumer(): Promise<void> {
  await consumer.disconnect();
  console.log('[Kafka Consumer] Disconnected');
}

export async function consumeTopic(
  topic: string,
  onMessage: (rawValue: string) => Promise<void>,
): Promise<void> {
  await consumer.subscribe({ topic, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      const rawValue = message.value?.toString() ?? '';
      if (!rawValue) {
        console.warn(`[Kafka Consumer] Empty message on ${topic}[${partition}]`);
        return;
      }
      await onMessage(rawValue);
    },
  });

  console.log(`[Kafka Consumer] Listening on topic "${topic}"`);
}
