import { Kafka, type Producer } from 'kafkajs';
import {
  getChannelPriorityTopic,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
  type NotificationChannel,
  type NotificationEvent,
} from '@notification-system/shared';
import { env } from './env.js';

export interface KafkaPartitionLag {
  partition: number;
  latestOffset: number;
  committedOffset: number;
  lag: number;
}

export interface KafkaGroupLag {
  groupId: string;
  topic: string;
  totalLag: number;
  partitions: KafkaPartitionLag[];
}

export interface KafkaLagReport {
  timestamp: string;
  totalLag: number;
  groups: KafkaGroupLag[];
}

const WORKER_GROUP_PREFIXES: Record<NotificationChannel, string> = {
  [NOTIFICATION_CHANNELS.EMAIL]: 'email-worker',
  [NOTIFICATION_CHANNELS.SMS]: 'sms-worker',
  [NOTIFICATION_CHANNELS.IN_APP]: 'inapp-worker',
};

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

/** Compute non-negative partition lag from Kafka high-watermark and committed offset strings. */
export function calculatePartitionLag(
  latestOffsetStr: string,
  committedOffsetStr: string,
): number {
  const latest = Math.max(0, Number(latestOffsetStr) || 0);
  // KafkaJS reports '-1' when a consumer group has not committed any offset yet
  const committedNum = Number(committedOffsetStr);
  const committed = Number.isFinite(committedNum) && committedNum >= 0 ? committedNum : 0;
  return Math.max(0, latest - committed);
}

/** Query Kafka Admin for consumer-group lag across the router and all 9 worker priority queues. */
export async function getKafkaConsumerLag(): Promise<KafkaLagReport> {
  const targets: Array<{ groupId: string; topic: string }> = [
    { groupId: 'notification-router-group', topic: env.kafkaTopic },
  ];

  for (const channel of Object.values(NOTIFICATION_CHANNELS)) {
    for (const priority of Object.values(NOTIFICATION_PRIORITIES)) {
      targets.push({
        groupId: `${WORKER_GROUP_PREFIXES[channel]}-${priority.toLowerCase()}-group`,
        topic: getChannelPriorityTopic(channel, priority),
      });
    }
  }

  const admin = kafka.admin();
  await admin.connect();

  try {
    const existingTopics = new Set(await admin.listTopics());
    const topicLatestMap = new Map<string, Map<number, string>>();

    for (const { topic } of targets) {
      if (!existingTopics.has(topic) || topicLatestMap.has(topic)) continue;
      const offsets = await admin.fetchTopicOffsets(topic);
      topicLatestMap.set(
        topic,
        new Map(offsets.map((o) => [o.partition, o.high])),
      );
    }

    const groups: KafkaGroupLag[] = [];
    let totalLag = 0;

    for (const { groupId, topic } of targets) {
      const latestByPartition = topicLatestMap.get(topic);
      if (!latestByPartition) continue;

      const groupOffsets = await admin.fetchOffsets({ groupId, topics: [topic] });
      const committedByPartition = new Map<number, string>(
        (groupOffsets[0]?.partitions ?? []).map((p) => [p.partition, p.offset]),
      );

      const partitions: KafkaPartitionLag[] = [];
      let groupLag = 0;

      for (const [partition, latestStr] of latestByPartition.entries()) {
        const committedStr = committedByPartition.get(partition) ?? '-1';
        const lag = calculatePartitionLag(latestStr, committedStr);
        const committedNum = Number(committedStr);
        partitions.push({
          partition,
          latestOffset: Math.max(0, Number(latestStr) || 0),
          committedOffset:
            Number.isFinite(committedNum) && committedNum >= 0 ? committedNum : 0,
          lag,
        });
        groupLag += lag;
      }

      totalLag += groupLag;
      groups.push({ groupId, topic, totalLag: groupLag, partitions });
    }

    return {
      timestamp: new Date().toISOString(),
      totalLag,
      groups,
    };
  } finally {
    await admin.disconnect();
  }
}