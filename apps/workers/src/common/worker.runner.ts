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

export async function startChannelWorker(
  options: StartChannelWorkerOptions,
): Promise<WorkerHandle> {
  const { workerName, topic, groupId, channel, deliver } = options;
  const consumer = createKafkaConsumer(groupId);

  await consumer.connect();
  await consumer.subscribe({ topic, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      const rawValue = message.value?.toString() ?? '';
      if (!rawValue) {
        console.warn(`[${workerName}] Empty message on ${topic}[${partition}]`);
        return;
      }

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

      if (job.channel !== channel) {
        console.warn(
          `[${workerName}] Channel mismatch: expected ${channel}, got ${job.channel} (eventId=${job.eventId})`,
        );
        return;
      }

      try {
        const existing = await NotificationModel.findById(job.notificationId)
          .select('status')
          .lean();

        if (existing?.status === 'SENT') {
          console.log(
            `[${workerName}] Already SENT, skipping duplicate (notificationId=${job.notificationId})`,
          );
          return;
        }

        await deliver(job);

        await NotificationModel.findByIdAndUpdate(job.notificationId, {
          status: 'SENT',
        });

        console.log(
          `[${workerName}] Delivered ${channel} notification (eventId=${job.eventId}, notificationId=${job.notificationId})`,
        );
      } catch (error) {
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

  return {
    stop: async (): Promise<void> => {
      await consumer.disconnect();
      console.log(`[${workerName}] Consumer disconnected`);
    },
  };
}