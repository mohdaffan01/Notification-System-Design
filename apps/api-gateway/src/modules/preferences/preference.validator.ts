

import { z } from 'zod';

const timeFormatRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const updatePreferenceSchema = z
  .object({
    emailEnabled: z.boolean().optional(),
    smsEnabled: z.boolean().optional(),
    inAppEnabled: z.boolean().optional(),
    digestEnabled: z.boolean().optional(),
    isMuted: z.boolean().optional(),
    categories: z
      .object({
        TRANSACTIONAL: z.boolean().optional(),
        PROMOTIONAL: z.boolean().optional(),
      })
      .optional(),
    preferredTime: z
      .object({
        enabled: z.boolean().optional(),
        startTime: z
          .string()
          .regex(timeFormatRegex, 'startTime must be HH:mm (24h)')
          .optional(),
        endTime: z
          .string()
          .regex(timeFormatRegex, 'endTime must be HH:mm (24h)')
          .optional(),
        timezone: z
          .string()
          .refine(isValidTimeZone, { message: 'Invalid IANA timezone' })
          .optional(),
      })
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one preference field must be provided',
  });

export type UpdatePreferenceInput = z.infer<typeof updatePreferenceSchema>;