import type { Producer } from 'kafkajs';
import { KAFKA_TOPICS } from '@notification-system/shared';
import { kafka } from './client.js';

const producer: Producer = kafka.producer(); 
/**
 * in producer has the following methods so we can use them like producer.connect() we can connect when ever we want to use it
 * {
  connect: [Function],      // Kafka broker se connect karne ke liye
  disconnect: [Function],   // Broker se disconnect karne ke liye
  send: [Function],         // Kisi topic me message bhejne ke liye
  sendBatch: [Function],    // Multiple topics me ek saath bhejne ke liye
  transaction: [Function],  // Transactional send ke liye
  on: [Function],           // Event listeners lagane ke liye
  events: { ... }           // Producer lifecycle event names
}
 */

export async function connectProducer(): Promise<void> {
  await producer.connect();
  console.log('[Kafka Producer] Connected');
}

export async function disconnectProducer(): Promise<void> {
  await producer.disconnect();
  console.log('[Kafka Producer] Disconnected');
}

export async function publishToTopic(
  topic: string,
  key: string,
  payload: unknown,
): Promise<void> {
  await producer.send({
    topic,
    messages: [{ key, value: JSON.stringify(payload) }],
  });
}

export async function sendToDlq(rawEvent: string, reason: string): Promise<void> {
  try {
    await producer.send({
      topic: KAFKA_TOPICS.DLQ,
      messages: [
        {
          value: JSON.stringify({
            rawEvent,
            reason,
            failedAt: new Date().toISOString(),
          }),
        },
      ],
    });
    console.warn(`[Kafka DLQ] Sent event to ${KAFKA_TOPICS.DLQ}: ${reason}`);
  } catch (error: unknown) {
    console.error('[Kafka DLQ] Failed to publish to DLQ:', error);
  }
}
