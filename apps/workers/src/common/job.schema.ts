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
  return channelJobSchema.parse(parsedJson);//always data comes in string form from kafka so we convert it into json
}

/**
 * ex : - suppose it is 
 * 
 * const badFieldRaw = JSON.stringify({
  notificationId: '675a1234abcd5678ef901234',
  eventId: 'evt_98765',
  userId: '675a0000abcd1111ef222233',
  category: 'TRANSACTIONAL',
  channel: 'WHATSAPP', // ❌ Allowed only - EMAIL, SMS, IN_APP hai
  priority: 'HIGH',
  recipient: '',       // ❌ Empty string not allowed (min(1))
  title: 'Hello',
  body: 'Test',
  retryCount: -1,      // ❌ Negative integer (min(0))
});

try {
  parseChannelJob(badFieldRaw);
} catch (err) {
  // ZodError throws -> and tell exactly what field is wrong
  console.error('Validation failed:', err);
}
 */