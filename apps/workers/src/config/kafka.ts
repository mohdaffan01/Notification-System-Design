import { Kafka, type Consumer, type Producer } from 'kafkajs';
import {
  getChannelPriorityTopic,
  KAFKA_TOPICS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
  type ChannelJob,
  type WorkerDlqPayload,
} from '@notification-system/shared';
import { env } from './env.js';

export const kafka = new Kafka({
  clientId: env.kafkaClientId,
  brokers: env.kafkaBrokers,
});

// Shared producer for publishing exhausted worker failures to notification-dlq
const workerProducer: Producer = kafka.producer();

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

export async function connectWorkerProducer(): Promise<void> {
  await workerProducer.connect();
  console.log('[Workers Kafka Producer] Connected');
}

export async function disconnectWorkerProducer(): Promise<void> {
  await workerProducer.disconnect();
  console.log('[Workers Kafka Producer] Disconnected');
}

// Send permanently failed jobs (after max retries) to the Dead Letter Queue
export async function publishToWorkerDlq(
  job: ChannelJob,
  errorReason: string,
): Promise<void> {
  const payload: WorkerDlqPayload = {
    source: 'worker',
    job,
    errorReason,
    failedAt: new Date().toISOString(),
  };

  try {
    await workerProducer.send({
      topic: KAFKA_TOPICS.DLQ,
      messages: [
        {
          key: job.eventId,
          value: JSON.stringify(payload),
        },
      ],
    });
    console.warn(
      `[Workers DLQ] Sent notificationId=${job.notificationId} to ${KAFKA_TOPICS.DLQ}: ${errorReason}`,
    );
  } catch (error: unknown) {
    console.error('[Workers DLQ] Failed to publish to DLQ:', error);
  }
}
