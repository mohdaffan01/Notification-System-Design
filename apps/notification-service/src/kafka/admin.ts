import {
  getChannelPriorityTopic,
  KAFKA_TOPICS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
} from '@notification-system/shared';
import { kafka } from './client.js';

const priorityTopics = Object.values(NOTIFICATION_CHANNELS).flatMap((channel) =>
  Object.values(NOTIFICATION_PRIORITIES).map((priority) => ({
    topic: getChannelPriorityTopic(channel, priority),
    numPartitions: 3,
    replicationFactor: 1,
  })),
);

const REQUIRED_TOPICS = [
  { topic: KAFKA_TOPICS.EVENTS, numPartitions: 3, replicationFactor: 1 },
  ...priorityTopics,
  { topic: KAFKA_TOPICS.DLQ, numPartitions: 1, replicationFactor: 1 },
];

export async function ensureTopicsExist(): Promise<void> {
  const admin = kafka.admin();
  await admin.connect();

  try {
    const existingTopics = await admin.listTopics();
    const missingTopics = REQUIRED_TOPICS.filter(
      (t) => !existingTopics.includes(t.topic),
    );

    if (missingTopics.length > 0) {
      await admin.createTopics({ topics: missingTopics });
      console.log(
        '[Kafka Admin] Created topics:',
        missingTopics.map((t) => t.topic).join(', '),
      );
    } else {
      console.log('[Kafka Admin] All required topics already exist');
    }
  } finally {
    await admin.disconnect();
  }
}
