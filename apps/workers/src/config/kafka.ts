import { Kafka, type Consumer } from 'kafkajs';
import {
  getChannelPriorityTopic,
  KAFKA_TOPICS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
} from '@notification-system/shared';
import { env } from './env.js';

export const kafka = new Kafka({
  clientId: env.kafkaClientId,
  brokers: env.kafkaBrokers,
});

const priorityTopics = Object.values(NOTIFICATION_CHANNELS).flatMap((channel) =>
  Object.values(NOTIFICATION_PRIORITIES).map((priority) => ({
    topic: getChannelPriorityTopic(channel, priority),
    numPartitions: 3,
    replicationFactor: 1,
  })),
);

const CHANNEL_TOPICS = [
  ...priorityTopics,
  { topic: KAFKA_TOPICS.DLQ, numPartitions: 1, replicationFactor: 1 },
];

export async function ensureChannelTopicsExist(): Promise<void> {
  const admin = kafka.admin();
  await admin.connect();

  try {
    const existingTopics = await admin.listTopics();
    const missingTopics = CHANNEL_TOPICS.filter(
      (t) => !existingTopics.includes(t.topic),
    );

    if (missingTopics.length > 0) {
      await admin.createTopics({ topics: missingTopics });
      console.log(
        '[Workers Kafka Admin] Created topics:',
        missingTopics.map((t) => t.topic).join(', '),
      );
    }
  } finally {
    await admin.disconnect();
  }
}

export function createKafkaConsumer(groupId: string): Consumer {
  return kafka.consumer({ groupId });
}
