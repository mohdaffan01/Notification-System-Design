import mongoose from 'mongoose';
import { z } from 'zod';

export const userIdParamSchema = z.object({
  id: z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), {
    message: 'Invalid user ID format',
  }),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{7,14}$/, 'Phone must be a valid E.164 number')
    .optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;