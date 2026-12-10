import type { ChannelJob, NotificationChannel } from '@notification-system/shared';
import { createKafkaConsumer } from '../config/kafka.js';
import { NotificationModel } from '../models/notification.model.js';
import { parseChannelJob } from './job.schema.js';

export interface StartChannelWorkerOptions {
  workerName: string;
  topic: string;
  groupId: string;
  channel: NotificationChannel;
  deliver: (job: ChannelJob) => Promise<void>;
}

export interface WorkerHandle {
  stop: () => Promise<void>;
}
/**
 * Starts a Kafka consumer for a specific notification channel (EMAIL, SMS, or IN_APP).
 * Handles payload validation, duplicate prevention, delivery execution, and MongoDB status updates.
 */
export async function startChannelWorker(
  options: StartChannelWorkerOptions,
): Promise<WorkerHandle> {
  const { workerName, topic, groupId, channel, deliver } = options;

  // Create and connect a Kafka consumer under the channel's consumer group
  const consumer = createKafkaConsumer(groupId);
  await consumer.connect();
  await consumer.subscribe({ topic, fromBeginning: false });

  // Continuously consume and process incoming ChannelJob messages
  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      // 1. Ignore empty Kafka messages
      const rawValue = message.value?.toString() ?? '';
      if (!rawValue) {
        console.warn(`[${workerName}] Empty message on ${topic}[${partition}]`);
        return;
      }

      // 2. Parse JSON and validate payload against the ChannelJob Zod schema
      let job: ChannelJob;
      try {
        job = parseChannelJob(rawValue);
      } catch (error) {
        console.error(
          `[${workerName}] Invalid ChannelJob payload on ${topic}[${partition}]:`,
          error,
        );
        return;
      }

      // 3. Guard against messages routed to the wrong channel topic
      if (job.channel !== channel) {
        console.warn(
          `[${workerName}] Channel mismatch: expected ${channel}, got ${job.channel} (eventId=${job.eventId})`,
        );
        return;
      }

      try {
        // 4. Idempotency check: skip if this notification was already delivered
        const existing = await NotificationModel.findById(job.notificationId)
          .select('status')
          .lean();

        if (existing?.status === 'SENT') {
          console.log(
            `[${workerName}] Already SENT, skipping duplicate (notificationId=${job.notificationId})`,
          );
          return;
        }

        // 5. Deliver via the channel-specific provider (Email / SMS / In-App)
        await deliver(job);

        // 6. Mark notification as SENT in MongoDB
        await NotificationModel.findByIdAndUpdate(job.notificationId, {
          status: 'SENT',
        });

        console.log(
          `[${workerName}] Delivered ${channel} notification (eventId=${job.eventId}, notificationId=${job.notificationId})`,
        );
      } catch (error) {
        // 7. Mark notification as FAILED on delivery/DB error (caught so consumer keeps running)
        console.error(
          `[${workerName}] Delivery failed (eventId=${job.eventId}, notificationId=${job.notificationId}):`,
          error,
        );

        await NotificationModel.findByIdAndUpdate(job.notificationId, {
          status: 'FAILED',
        });
      }
    },
  });

  console.log(
    `[${workerName}] Listening on topic "${topic}" (groupId="${groupId}")`,
  );

  // Return shutdown handle for graceful disconnect on SIGINT/SIGTERM
  return {
    stop: async (): Promise<void> => {
      await consumer.disconnect();
      console.log(`[${workerName}] Consumer disconnected`);
    },
  };
}