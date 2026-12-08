import { REDIS_KEYS, REDIS_TTL } from '@notification-system/shared';
import { redisClient } from '../../config/redis.js';
import { AppError } from '../../middlewares/error.middleware.js';
import {
  NotificationPreferenceModel,
  type NotificationPreferenceDocument,
} from '../../models/notification-preference.model.js';
import { UserModel, type UserDocument } from '../../models/user.model.js';
import type { CreateUserInput } from './user.schema.js';

export interface UserPresenceStatus {
  userId: string;
  online: boolean;
  ttlSeconds: number;
}

export async function createUserWithDefaults(
  input: CreateUserInput,
): Promise<{ user: UserDocument; preferences: NotificationPreferenceDocument }> {
  const existing = await UserModel.findOne({ email: input.email }).lean();
  if (existing) {
    throw new AppError('User with this email already exists', 409);
  }

  const user = await UserModel.create(input);
  const preferences = await NotificationPreferenceModel.create({
    userId: user._id,
  });

  return { user, preferences };
}

export async function getUserWithPreferences(userId: string): Promise<{
  user: UserDocument;
  preferences: NotificationPreferenceDocument | null;
}> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const preferences = await NotificationPreferenceModel.findOne({
    userId: user._id,
  });

  return { user, preferences };
}

export async function recordUserHeartbeat(
  userId: string,
): Promise<UserPresenceStatus> {
  const userExists = await UserModel.exists({ _id: userId });
  if (!userExists) {
    throw new AppError('User not found', 404);
  }

  try {
    await redisClient.set(
      REDIS_KEYS.userOnline(userId),
      '1',
      'EX',
      REDIS_TTL.ONLINE_STATUS_SECONDS,
    );
    return {
      userId,
      online: true,
      ttlSeconds: REDIS_TTL.ONLINE_STATUS_SECONDS,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown Redis error';
    console.warn(`[Presence] Failed to record heartbeat: ${msg}`);
    return { userId, online: false, ttlSeconds: 0 };
  }
}

export async function markUserOffline(
  userId: string,
): Promise<UserPresenceStatus> {
  const userExists = await UserModel.exists({ _id: userId });
  if (!userExists) {
    throw new AppError('User not found', 404);
  }

  try {
    await redisClient.del(REDIS_KEYS.userOnline(userId));
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown Redis error';
    console.warn(`[Presence] Failed to clear online status: ${msg}`);
  }

  return { userId, online: false, ttlSeconds: 0 };
}

export async function getUserOnlineStatus(
  userId: string,
): Promise<UserPresenceStatus> {
  const userExists = await UserModel.exists({ _id: userId });
  if (!userExists) {
    throw new AppError('User not found', 404);
  }

  try {
    const ttl = await redisClient.ttl(REDIS_KEYS.userOnline(userId));
    return {
      userId,
      online: ttl > 0,
      ttlSeconds: ttl > 0 ? ttl : 0,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown Redis error';
    console.warn(`[Presence] Failed to read online status: ${msg}`);
    return { userId, online: false, ttlSeconds: 0 };
  }
}