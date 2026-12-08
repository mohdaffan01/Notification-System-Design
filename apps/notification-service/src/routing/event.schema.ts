import { z } from 'zod';
import { EVENT_TYPES } from '@notification-system/shared';

export const incomingEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.enum([
    EVENT_TYPES.USER_REGISTERED,
    EVENT_TYPES.ORDER_PLACED,
    EVENT_TYPES.PAYMENT_SUCCESSFUL,
    EVENT_TYPES.PASSWORD_RESET,
    EVENT_TYPES.PROMOTIONAL_OFFER,
  ]),
  timestamp: z.string().min(1),
  payload: z
    .object({
      userId: z.string().min(1),
    })
    .passthrough(),
});

export type ValidatedNotificationEvent = z.infer<typeof incomingEventSchema>;