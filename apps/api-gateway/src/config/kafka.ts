import { Kafka, type Producer } from 'kafkajs';
import type { NotificationEvent } from '@notification-system/shared';
import { env } from './env.js';

const kafka = new Kafka({
  clientId: env.kafkaClientId,
  brokers: env.kafkaBrokers,
});

export const producer: Producer = kafka.producer();

export async function connectKafkaProducer(): Promise<void> {
  await producer.connect();//connect with kafka broker 
  console.log('Kafka Producer connected');
}

export async function disconnectKafkaProducer(): Promise<void> {
  await producer.disconnect();//after (SIGINT / SIGTERM)
  console.log('Kafka Producer disconnected');
}
//this function use for publish the Validation notification event to Kafka topic
export async function publishNotificationEvent(
  event: NotificationEvent,
): Promise<void> {
  await producer.send({//Kakfkajs send msg to--> Kafka broker from producer
    topic: env.kafkaTopic,// 'notification-events' 
    messages: [
      {
        key: event.type,
        value: JSON.stringify(event),//kafka only accept string/bytes so we make string from object
      },
    ],
  });
}