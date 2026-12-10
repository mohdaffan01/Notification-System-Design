import { z } from 'zod';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
  type ChannelJob,
} from '@notification-system/shared';

export const channelJobSchema = z.object({
  notificationId: z.string().min(1),
  eventId: z.string().min(1),
  userId: z.string().min(1),
  category: z.enum([
    NOTIFICATION_CATEGORIES.TRANSACTIONAL,
    NOTIFICATION_CATEGORIES.PROMOTIONAL,
  ]),
  channel: z.enum([
    NOTIFICATION_CHANNELS.EMAIL,
    NOTIFICATION_CHANNELS.SMS,
    NOTIFICATION_CHANNELS.IN_APP,
  ]),
  priority: z.enum([
    NOTIFICATION_PRIORITIES.HIGH,
    NOTIFICATION_PRIORITIES.MEDIUM,
    NOTIFICATION_PRIORITIES.LOW,
  ]),
  recipient: z.string().min(1),
  title: z.string().min(1),
  body: z.string().min(1),
  retryCount: z.number().int().min(0),
});

export function parseChannelJob(raw: string): ChannelJob {
  const parsedJson: unknown = JSON.parse(raw);
  return channelJobSchema.parse(parsedJson);
}