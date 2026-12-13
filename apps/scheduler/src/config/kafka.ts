import { Kafka, type Producer } from 'kafkajs';
import { KAFKA_TOPICS, type ChannelJob } from '@notification-system/shared';
import { env } from './env.js';

const kafka = new Kafka({
  clientId: env.kafkaClientId,
  brokers: env.kafkaBrokers,
});

const producer: Producer = kafka.producer();

// Ensure notification-email-low topic exists even if scheduler starts before workers
export async function ensureEmailLowTopicExists(): Promise<void> {
  const admin = kafka.admin();
  await admin.connect();

  try {
    const existingTopics = await admin.listTopics();
    if (!existingTopics.includes(KAFKA_TOPICS.EMAIL_LOW)) {
      await admin.createTopics({
        topics: [
          {
            topic: KAFKA_TOPICS.EMAIL_LOW,
            numPartitions: 3,
            replicationFactor: 1,
          },
        ],
      });
      console.log(
        `[Scheduler Kafka Admin] Created topic: ${KAFKA_TOPICS.EMAIL_LOW}`,
      );
    }
  } finally {
    await admin.disconnect();
  }
}

export async function connectSchedulerProducer(): Promise<void> {
  await producer.connect();
  console.log('[Scheduler Kafka Producer] Connected');
}

export async function disconnectSchedulerProducer(): Promise<void> {
  await producer.disconnect();
  console.log('[Scheduler Kafka Producer] Disconnected');
}

// Publish the aggregated digest email job onto the LOW priority email lane
export async function publishDigestJob(
  userId: string,
  job: ChannelJob,
): Promise<void> {
  await producer.send({
    topic: KAFKA_TOPICS.EMAIL_LOW,
    messages: [
      {
        key: userId,
        value: JSON.stringify(job),
      },
    ],
  });
}
