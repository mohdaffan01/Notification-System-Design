import { z } from 'zod';
import { EVENT_TYPES } from '@notification-system/shared';
// Validates incoming POST /api/events request body:
// - type must be one of the allowed notification event types
// - payload must be a JSON object (string keys with any values)
export const publishEventSchema = z.object({
  type: z.enum([
    EVENT_TYPES.USER_REGISTERED,
    EVENT_TYPES.ORDER_PLACED,
    EVENT_TYPES.PAYMENT_SUCCESSFUL,
    EVENT_TYPES.PASSWORD_RESET,
    EVENT_TYPES.PROMOTIONAL_OFFER,
  ]),//only these 4 types allowed
  payload: z.record(z.string(), z.unknown()),
});