/**
 * - this is the brain 
 * Finds the user in MongoDB using UserModel (user.model.ts).
Decides whether the event is TRANSACTIONAL or PROMOTIONAL, determines which channels it will go to (EMAIL, SMS, IN_APP), and builds the title, body, and priority.
For each channel, saves status: 'PENDING' in MongoDB using NotificationModel.create(...) (notification.model.ts) (if (eventId, channel) is a duplicate, it skips it).
Calls publishToTopic(...) (producer.ts) to send the job to the notification-email, notification-sms, and notification-inapp topics.
 */

import mongoose from 'mongoose';
import {
  EVENT_CATEGORY_MAP,
  EVENT_TYPES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_PRIORITIES,
  NOTIFICATION_STATUSES,
  NOTIFICATION_CHANNELS,
  createLogger,
  getChannelPriorityTopic,
  type NotificationPriority,
  type ChannelJob,
  type EventType,
  type NotificationCategory,
  type NotificationChannel,
} from '@notification-system/shared';
import { publishToTopic } from '../kafka/producer.js';
import { NotificationModel } from '../models/notification.model.js';
import { UserModel } from '../models/user.model.js';
import { isUserOnline } from '../services/presence.service.js';
import {
  evaluateSmartChannels,
  getUserPreferences,
} from '../services/preference.service.js';
import { pushPendingDigestItem } from '../services/digest.service.js';
import type { ValidatedNotificationEvent } from './event.schema.js';
import { NotificationHistoryModel } from '../models/notification-history.model.js';

const logger = createLogger('notification-service');

function resolveCandidateChannels(
  eventType: EventType,
  category: NotificationCategory,
  hasPhone: boolean,
): NotificationChannel[] {
  if (category === NOTIFICATION_CATEGORIES.PROMOTIONAL) {
    return [NOTIFICATION_CHANNELS.EMAIL, NOTIFICATION_CHANNELS.IN_APP];
  }

  switch (eventType) {
    case EVENT_TYPES.PASSWORD_RESET:
      return hasPhone
        ? [NOTIFICATION_CHANNELS.EMAIL, NOTIFICATION_CHANNELS.SMS]
        : [NOTIFICATION_CHANNELS.EMAIL];
    case EVENT_TYPES.PAYMENT_SUCCESSFUL:
    case EVENT_TYPES.ORDER_PLACED:
      return hasPhone
        ? [
            NOTIFICATION_CHANNELS.EMAIL,
            NOTIFICATION_CHANNELS.SMS,
            NOTIFICATION_CHANNELS.IN_APP,
          ]
        : [NOTIFICATION_CHANNELS.EMAIL, NOTIFICATION_CHANNELS.IN_APP];
    case EVENT_TYPES.USER_REGISTERED:
    default:
      return [NOTIFICATION_CHANNELS.EMAIL, NOTIFICATION_CHANNELS.IN_APP];
  }
}

function buildContent(event: ValidatedNotificationEvent): {
  title: string;
  body: string;
  priority: NotificationPriority;
} {
  switch (event.type) {
    case EVENT_TYPES.PASSWORD_RESET:
      return {
        title: 'Password Reset Request',
        body: 'Use the verification link to reset your password.',
        priority: NOTIFICATION_PRIORITIES.HIGH,
      };
    case EVENT_TYPES.PAYMENT_SUCCESSFUL:
      return {
        title: 'Payment Successful',
        body: 'Your payment has been confirmed.',
        priority: NOTIFICATION_PRIORITIES.HIGH,
      };
    case EVENT_TYPES.ORDER_PLACED:
      return {
        title: 'Order Confirmed',
        body: 'Your order has been placed successfully.',
        priority: NOTIFICATION_PRIORITIES.MEDIUM,
      };
    case EVENT_TYPES.USER_REGISTERED:
      return {
        title: 'Welcome to DNS',
        body: 'Your account has been created successfully.',
        priority: NOTIFICATION_PRIORITIES.MEDIUM,
      };
    case EVENT_TYPES.PROMOTIONAL_OFFER:
      return {
        title: 'Special Offer Just for You',
        body: 'Check out our latest offers available this week.',
        priority: NOTIFICATION_PRIORITIES.LOW,
      };
  }
}

export async function routeNotificationEvent(
  event: ValidatedNotificationEvent,
): Promise<void> {
  const { userId } = event.payload;

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new Error(`Invalid MongoDB userId format: ${userId}`);
  }

  const user = await UserModel.findById(userId).lean();
  if (!user) {
    throw new Error(`Recipient user not found: ${userId}`);
  }

  const category = EVENT_CATEGORY_MAP[event.type];
  const candidateChannels = resolveCandidateChannels(
    event.type,
    category,
    Boolean(user.phone),
  );
  const { title, body, priority } = buildContent(event);

  const [preferences, online] = await Promise.all([
    getUserPreferences(String(user._id)),
    isUserOnline(String(user._id)),
  ]);

  const decision = evaluateSmartChannels({
    eventType: event.type,
    category,
    candidateChannels,
    preferences,
    isOnline: online,
  });

  if (decision.channels.length === 0) {
    const fallbackChannel = candidateChannels[0] ?? NOTIFICATION_CHANNELS.IN_APP;
    try {
      const skipped = await NotificationModel.create({
        eventId: event.eventId,
        userId: user._id,
        eventType: event.type,
        category,
        channel: fallbackChannel,
        priority,
        status: NOTIFICATION_STATUSES.SKIPPED,
        title,
        body,
      });

      await NotificationHistoryModel.create({
        notificationId: skipped._id,
        eventId: event.eventId,
        channel: fallbackChannel,
        status: NOTIFICATION_STATUSES.SKIPPED,
        attempt: 0,
        errorReason: decision.skipReason,
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code: unknown }).code === 11000
      ) {
        return;
      }
      throw error;
    }

    logger.info('Event skipped by preference filter', {
      eventId: event.eventId,
      eventType: event.type,
      userId: String(user._id),
      reason: decision.skipReason ?? 'Preference filter',
    });
    return;
  }

  // Buffer LOW priority alerts into Redis digest when user opted into digest emails
  if (
    priority === NOTIFICATION_PRIORITIES.LOW &&
    preferences.digestEnabled &&
    preferences.emailEnabled
  ) {
    const buffered = await pushPendingDigestItem(String(user._id), {
      eventId: event.eventId,
      eventType: event.type,
      category,
      title,
      body,
      createdAt: event.timestamp,
    });

    if (buffered) {
      logger.info('Buffered low-priority event for digest', {
        eventId: event.eventId,
        eventType: event.type,
        userId: String(user._id),
      });
      return;
    }
  }

  for (const channel of decision.channels) {
    const recipient =
      channel === NOTIFICATION_CHANNELS.SMS
        ? (user.phone ?? '')
        : channel === NOTIFICATION_CHANNELS.EMAIL
          ? user.email
          : String(user._id);

    if (!recipient) continue;

    try {
      const notification = await NotificationModel.create({
        eventId: event.eventId,
        userId: user._id,
        eventType: event.type,
        category,
        channel,
        priority,
        status: NOTIFICATION_STATUSES.PENDING,
        title,
        body,
      });

      await NotificationHistoryModel.create({
        notificationId: notification._id,
        eventId: event.eventId,
        channel,
        status: NOTIFICATION_STATUSES.PENDING,
        attempt: 0,
      });

      const job: ChannelJob = {
        notificationId: String(notification._id),
        eventId: event.eventId,
        userId: String(user._id),
        category,
        channel,
        priority,
        recipient,
        title,
        body,
        retryCount: 0,
      };

      const targetTopic = getChannelPriorityTopic(channel, priority);
      await publishToTopic(targetTopic, String(user._id), job);

      logger.info('Routed notification job', {
        eventId: event.eventId,
        notificationId: String(notification._id),
        eventType: event.type,
        category,
        channel,
        priority,
        online,
        topic: targetTopic,
        userId: String(user._id),
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code: unknown }).code === 11000
      ) {
        logger.warn('Duplicate event skipped', {
          eventId: event.eventId,
          channel,
        });
        continue;
      }
      throw error;
    }
  }
}