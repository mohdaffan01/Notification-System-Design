import {
  createLogger,
  getChannelPriorityTopic,
  NOTIFICATION_PRIORITIES,
  NOTIFICATION_STATUSES,
  type ChannelJob,
  type NotificationChannel,
  type NotificationPriority,
  type NotificationStatus,
  type ProviderResponse,
} from '@notification-system/shared';
import type { Consumer } from 'kafkajs';
import { env } from '../config/env.js';
import { createKafkaConsumer, publishToWorkerDlq } from '../config/kafka.js';
import { NotificationHistoryModel } from '../models/notification-history.model.js';
import { NotificationModel } from '../models/notification.model.js';
import { parseChannelJob } from './job.schema.js';
import { checkUserRateLimit, waitForChannelRateSlot } from './rate-limiter.js';

const logger = createLogger('workers');

export interface StartChannelWorkerOptions {
  workerName: string;
  groupIdPrefix: string;
  channel: NotificationChannel;
  deliver: (job: ChannelJob) => Promise<ProviderResponse>;
}

export interface WorkerHandle {
  stop: () => Promise<void>;
}

const TERMINAL_STATUSES = new Set<NotificationStatus>([
  NOTIFICATION_STATUSES.SENT,
  NOTIFICATION_STATUSES.DLQ,
  NOTIFICATION_STATUSES.SKIPPED,
]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Bound each provider call with a timeout so hanging sockets cannot stall a worker
async function deliverWithTimeout(
  deliver: (job: ChannelJob) => Promise<ProviderResponse>,
  job: ChannelJob,
  timeoutMs: number,
): Promise<ProviderResponse> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Delivery timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([deliver(job), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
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
  //take 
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

    try {
      const existing = await NotificationModel.findById(job.notificationId)
        .select('status retryCount')
        .lean();

      // Idempotency guard: skip if this notification already reached a terminal state
      if (existing && TERMINAL_STATUSES.has(existing.status)) {
        console.log(
          `[${workerName}:${priority}] Already ${existing.status}, skipping duplicate (notificationId=${job.notificationId})`,
        );
        return;
      }

      // Per-user hourly rate limit (spam protection); HIGH priority alerts bypass
      const userLimit = await checkUserRateLimit(job.userId, channel, priority);
      if (!userLimit.allowed) {
        const skipReason = `User hourly rate limit exceeded (${userLimit.count}/${userLimit.limit} for ${channel})`;
        const skipResponse: ProviderResponse = {
          provider: channel.toLowerCase(),
          error: skipReason,
        };

        await NotificationModel.findByIdAndUpdate(job.notificationId, {
          status: NOTIFICATION_STATUSES.SKIPPED,
          providerResponse: skipResponse,
        });

        await NotificationHistoryModel.create({
          notificationId: job.notificationId,
          eventId: job.eventId,
          channel,
          status: NOTIFICATION_STATUSES.SKIPPED,
          attempt: 0,
          providerResponse: skipResponse,
          errorReason: skipReason,
        });

        logger.warn('Notification skipped by user rate limit', {
          workerName,
          priority,
          channel,
          notificationId: job.notificationId,
          eventId: job.eventId,
          reason: skipReason,
        });
        return;
      }

      let retryCount = existing?.retryCount ?? job.retryCount;

      while (true) {
        const attempt = retryCount + 1;

        // Per-channel throughput control (e.g., max 8 emails/sec) before calling provider
        await waitForChannelRateSlot(channel);

        await NotificationModel.findByIdAndUpdate(job.notificationId, {
          status: NOTIFICATION_STATUSES.PROCESSING,
          retryCount,
        });

        await NotificationHistoryModel.create({
          notificationId: job.notificationId,
          eventId: job.eventId,
          channel,
          status: NOTIFICATION_STATUSES.PROCESSING,
          attempt,
        });

        try {
          const providerResponse = await deliverWithTimeout(
            deliver,
            job,
            env.deliveryTimeoutMs,
          );

          await NotificationModel.findByIdAndUpdate(job.notificationId, {
            status: NOTIFICATION_STATUSES.SENT,
            retryCount,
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

          logger.info('Notification delivered', {
            workerName,
            priority,
            channel,
            eventId: job.eventId,
            notificationId: job.notificationId,
            attempt,
          });
          return;
        } catch (error) {
          const errorReason =
            error instanceof Error ? error.message : 'Unknown delivery error';
          const failedResponse: ProviderResponse = {
            provider: channel.toLowerCase(),
            error: errorReason,
          };
          //Retry only if max retry limit is not reached yet
          if (retryCount < env.maxRetries) {
            retryCount += 1;
            // Exponential backoff: 2^retryCount * baseDelayMs (2s -> 4s -> 8s)
            const backoffMs = Math.pow(2, retryCount) * env.retryBaseDelayMs;

            logger.warn('Delivery failed, scheduling retry', {
              workerName,
              priority,
              channel,
              notificationId: job.notificationId,
              eventId: job.eventId,
              attempt,
              retryCount,
              maxRetries: env.maxRetries,
              backoffMs,
              error: errorReason,
            });

            await NotificationModel.findByIdAndUpdate(job.notificationId, {
              status: NOTIFICATION_STATUSES.RETRYING,
              retryCount,
              providerResponse: failedResponse,
            });

            await NotificationHistoryModel.create({
              notificationId: job.notificationId,
              eventId: job.eventId,
              channel,
              status: NOTIFICATION_STATUSES.RETRYING,
              attempt,
              providerResponse: failedResponse,
              errorReason,
            });

            await sleep(backoffMs);
            continue;
          }

          logger.error('Retries exhausted, publishing to DLQ', {
            workerName,
            priority,
            channel,
            eventId: job.eventId,
            notificationId: job.notificationId,
            retryCount,
            error: errorReason,
          });

          await NotificationModel.findByIdAndUpdate(job.notificationId, {
            status: NOTIFICATION_STATUSES.DLQ,
            retryCount,
            providerResponse: failedResponse,
          });

          await NotificationHistoryModel.create({
            notificationId: job.notificationId,
            eventId: job.eventId,
            channel,
            status: NOTIFICATION_STATUSES.DLQ,
            attempt,
            providerResponse: failedResponse,
            errorReason,
          });
          
          //Move job to Dead Letter Queue after all retries fail, then stop processing it
          await publishToWorkerDlq({ ...job, retryCount }, errorReason);
          return;
        }
      }
    } catch (error) {
      console.error(
        `[${workerName}:${priority}] Unexpected runner error (eventId=${job.eventId}, notificationId=${job.notificationId}):`,
        error,
      );
    }
  };

  for (const priority of priorities) {//this will run for high,medium,low 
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

        await waitForHigherPriority(priority);//if job is MEDIUM/LOW and HIGH job is running  then wait for 50ms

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