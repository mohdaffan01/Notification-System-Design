import { KAFKA_TOPICS } from '@notification-system/shared';
import { kafka } from './client.js';

const REQUIRED_TOPICS = [ // we are defining all topics here
  { topic: KAFKA_TOPICS.EVENTS, numPartitions: 3, replicationFactor: 1 },
  { topic: KAFKA_TOPICS.EMAIL, numPartitions: 3, replicationFactor: 1 },
  { topic: KAFKA_TOPICS.SMS, numPartitions: 3, replicationFactor: 1 },
  { topic: KAFKA_TOPICS.IN_APP, numPartitions: 3, replicationFactor: 1 },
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
