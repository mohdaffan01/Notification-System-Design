
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
  NOTIFICATION_STATUSES,
} from '@notification-system/shared';

export const notificationIdParamSchema = z.object({
  id: z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), {
    message: 'Invalid notification ID format',
  }),
});

export const userNotificationsQuerySchema = z.object({
  status: z
    .enum(Object.values(NOTIFICATION_STATUSES) as [string, ...string[]])
    .optional(),
  channel: z
    .enum(Object.values(NOTIFICATION_CHANNELS) as [string, ...string[]])
    .optional(),
  priority: z
    .enum(Object.values(NOTIFICATION_PRIORITIES) as [string, ...string[]])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type UserNotificationsQuery = z.infer<typeof userNotificationsQuerySchema>;