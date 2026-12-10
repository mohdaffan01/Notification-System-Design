import {
  getChannelPriorityTopic,
  NOTIFICATION_PRIORITIES,
  NOTIFICATION_STATUSES,
  type ChannelJob,
  type NotificationChannel,
  type NotificationPriority,
  type ProviderResponse,
} from '@notification-system/shared';
import type { Consumer } from 'kafkajs';
import { createKafkaConsumer } from '../config/kafka.js';
import { NotificationHistoryModel } from '../models/notification-history.model.js';
import { NotificationModel } from '../models/notification.model.js';
import { parseChannelJob } from './job.schema.js';

export interface StartChannelWorkerOptions {
  workerName: string;
  groupIdPrefix: string;
  channel: NotificationChannel;
  deliver: (job: ChannelJob) => Promise<ProviderResponse>;
}

export interface WorkerHandle {
  stop: () => Promise<void>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safePause(consumer: Consumer, topic: string): void {
  try {
    consumer.pause([{ topic }]);
  } catch {
    // Ignore if partitions are not assigned yet during rebalance
  }
}

function safeResume(consumer: Consumer, topic: string): void {
  try {
    consumer.resume([{ topic }]);
  } catch {
    // Ignore if partitions are not assigned yet during rebalance
  }
}

export async function startChannelWorker(
  options: StartChannelWorkerOptions,
): Promise<WorkerHandle> {
  const { workerName, groupIdPrefix, channel, deliver } = options;

  const priorities: NotificationPriority[] = [
    NOTIFICATION_PRIORITIES.HIGH,
    NOTIFICATION_PRIORITIES.MEDIUM,
    NOTIFICATION_PRIORITIES.LOW,
  ];

  const consumers = new Map<
    NotificationPriority,
    { consumer: Consumer; topic: string }
  >();

  let activeHighCount = 0;
  let activeMediumCount = 0;

  const pauseLowerPriorities = (priority: NotificationPriority): void => {
    if (priority === NOTIFICATION_PRIORITIES.HIGH) {
      const med = consumers.get(NOTIFICATION_PRIORITIES.MEDIUM);
      const low = consumers.get(NOTIFICATION_PRIORITIES.LOW);
      if (med) safePause(med.consumer, med.topic);
      if (low) safePause(low.consumer, low.topic);
    } else if (priority === NOTIFICATION_PRIORITIES.MEDIUM) {
      const low = consumers.get(NOTIFICATION_PRIORITIES.LOW);
      if (low) safePause(low.consumer, low.topic);
    }
  };

  const resumeLowerPriorities = (priority: NotificationPriority): void => {
    if (priority === NOTIFICATION_PRIORITIES.HIGH && activeHighCount === 0) {
      const med = consumers.get(NOTIFICATION_PRIORITIES.MEDIUM);
      if (med) safeResume(med.consumer, med.topic);
      if (activeMediumCount === 0) {
        const low = consumers.get(NOTIFICATION_PRIORITIES.LOW);
        if (low) safeResume(low.consumer, low.topic);
      }
    } else if (
      priority === NOTIFICATION_PRIORITIES.MEDIUM &&
      activeMediumCount === 0 &&
      activeHighCount === 0
    ) {
      const low = consumers.get(NOTIFICATION_PRIORITIES.LOW);
      if (low) safeResume(low.consumer, low.topic);
    }
  };

  const waitForHigherPriority = async (
    priority: NotificationPriority,
  ): Promise<void> => {
    if (priority === NOTIFICATION_PRIORITIES.MEDIUM) {
      while (activeHighCount > 0) {
        await sleep(50);
      }
    } else if (priority === NOTIFICATION_PRIORITIES.LOW) {
      while (activeHighCount > 0 || activeMediumCount > 0) {
        await sleep(50);
      }
    }
  };

  const processJob = async (
    topic: string,
    partition: number,
    priority: NotificationPriority,
    rawValue: string,
  ): Promise<void> => {
    let job: ChannelJob;
    try {
      job = parseChannelJob(rawValue);
    } catch (error) {
      console.error(
        `[${workerName}:${priority}] Invalid ChannelJob payload on ${topic}[${partition}]:`,
        error,
      );
      return;
    }

    if (job.channel !== channel) {
      console.warn(
        `[${workerName}:${priority}] Channel mismatch: expected ${channel}, got ${job.channel} (eventId=${job.eventId})`,
      );
      return;
    }

    const attempt = job.retryCount + 1;

    try {
      const existing = await NotificationModel.findById(job.notificationId)
        .select('status')
        .lean();

      if (existing?.status === NOTIFICATION_STATUSES.SENT) {
        console.log(
          `[${workerName}:${priority}] Already SENT, skipping duplicate (notificationId=${job.notificationId})`,
        );
        return;
      }

      await NotificationModel.findByIdAndUpdate(job.notificationId, {
        status: NOTIFICATION_STATUSES.PROCESSING,
      });

      await NotificationHistoryModel.create({
        notificationId: job.notificationId,
        eventId: job.eventId,
        channel,
        status: NOTIFICATION_STATUSES.PROCESSING,
        attempt,
      });

      const providerResponse = await deliver(job);

      await NotificationModel.findByIdAndUpdate(job.notificationId, {
        status: NOTIFICATION_STATUSES.SENT,
        providerResponse,
      });

      await NotificationHistoryModel.create({
        notificationId: job.notificationId,
        eventId: job.eventId,
        channel,
        status: NOTIFICATION_STATUSES.SENT,
        attempt,
        providerResponse,
      });

      console.log(
        `[${workerName}:${priority}] Delivered ${channel} (eventId=${job.eventId}, notificationId=${job.notificationId})`,
      );
    } catch (error) {
      const errorReason =
        error instanceof Error ? error.message : 'Unknown delivery error';
      const failedResponse: ProviderResponse = {
        provider: channel.toLowerCase(),
        error: errorReason,
      };

      console.error(
        `[${workerName}:${priority}] Delivery failed (eventId=${job.eventId}, notificationId=${job.notificationId}):`,
        error,
      );

      await NotificationModel.findByIdAndUpdate(job.notificationId, {
        status: NOTIFICATION_STATUSES.FAILED,
        providerResponse: failedResponse,
      });

      await NotificationHistoryModel.create({
        notificationId: job.notificationId,
        eventId: job.eventId,
        channel,
        status: NOTIFICATION_STATUSES.FAILED,
        attempt,
        providerResponse: failedResponse,
        errorReason,
      });
    }
  };

  for (const priority of priorities) {
    const topic = getChannelPriorityTopic(channel, priority);
    const groupId = `${groupIdPrefix}-${priority.toLowerCase()}-group`;
    const consumer = createKafkaConsumer(groupId);

    consumers.set(priority, { consumer, topic });

    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: false });

    await consumer.run({
      eachMessage: async ({ partition, message }) => {
        const rawValue = message.value?.toString() ?? '';
        if (!rawValue) {
          console.warn(
            `[${workerName}:${priority}] Empty message on ${topic}[${partition}]`,
          );
          return;
        }

        await waitForHigherPriority(priority);

        if (priority === NOTIFICATION_PRIORITIES.HIGH) activeHighCount += 1;
        if (priority === NOTIFICATION_PRIORITIES.MEDIUM) activeMediumCount += 1;
        pauseLowerPriorities(priority);

        try {
          await processJob(topic, partition, priority, rawValue);
        } finally {
          if (priority === NOTIFICATION_PRIORITIES.HIGH) activeHighCount -= 1;
          if (priority === NOTIFICATION_PRIORITIES.MEDIUM)
            activeMediumCount -= 1;
          resumeLowerPriorities(priority);
        }
      },
    });

    console.log(
      `[${workerName}:${priority}] Listening on "${topic}" (groupId="${groupId}")`,
    );
  }

  return {
    stop: async (): Promise<void> => {
      await Promise.all(
        Array.from(consumers.values()).map(async ({ consumer }) => {
          await consumer.disconnect();
        }),
      );
      console.log(`[${workerName}] All priority consumers disconnected`);
    },
  };
}