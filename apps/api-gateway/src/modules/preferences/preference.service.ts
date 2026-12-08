import { AppError } from '../../middlewares/error.middleware.js';
import {
  NotificationPreferenceModel,
  type NotificationPreferenceDocument,
} from '../../models/notification-preference.model.js';
import { UserModel } from '../../models/user.model.js';
import type { UpdatePreferenceInput } from './preference.validator.js';

export async function getPreferencesByUserId(
  userId: string,
): Promise<NotificationPreferenceDocument> {
  const userExists = await UserModel.exists({ _id: userId });
  if (!userExists) {
    throw new AppError('User not found', 404);
  }

  let preferences = await NotificationPreferenceModel.findOne({ userId });
  if (!preferences) {
    preferences = await NotificationPreferenceModel.create({ userId });
  }

  return preferences;
}

export async function updatePreferencesByUserId(
  userId: string,
  input: UpdatePreferenceInput,
): Promise<NotificationPreferenceDocument> {
  const userExists = await UserModel.exists({ _id: userId });
  if (!userExists) {
    throw new AppError('User not found', 404);
  }

  // Ensure document exists before applying partial dot-notation $set
  await NotificationPreferenceModel.updateOne(
    { userId },
    { $setOnInsert: { userId } },
    { upsert: true },
  );

  const updates: Record<string, boolean | string> = {};

  if (input.emailEnabled !== undefined) updates.emailEnabled = input.emailEnabled;
  if (input.smsEnabled !== undefined) updates.smsEnabled = input.smsEnabled;
  if (input.inAppEnabled !== undefined) updates.inAppEnabled = input.inAppEnabled;
  if (input.digestEnabled !== undefined) updates.digestEnabled = input.digestEnabled;
  if (input.isMuted !== undefined) updates.isMuted = input.isMuted;

  if (input.categories?.TRANSACTIONAL !== undefined) {
    updates['categories.TRANSACTIONAL'] = input.categories.TRANSACTIONAL;
  }
  if (input.categories?.PROMOTIONAL !== undefined) {
    updates['categories.PROMOTIONAL'] = input.categories.PROMOTIONAL;
  }

  if (input.preferredTime?.enabled !== undefined) {
    updates['preferredTime.enabled'] = input.preferredTime.enabled;
  }
  if (input.preferredTime?.startTime !== undefined) {
    updates['preferredTime.startTime'] = input.preferredTime.startTime;
  }
  if (input.preferredTime?.endTime !== undefined) {
    updates['preferredTime.endTime'] = input.preferredTime.endTime;
  }
  if (input.preferredTime?.timezone !== undefined) {
    updates['preferredTime.timezone'] = input.preferredTime.timezone;
  }

  const updated = await NotificationPreferenceModel.findOneAndUpdate(
    { userId },
    { $set: updates },
    { new: true, runValidators: true },
  );

  if (!updated) {
    throw new AppError('Preferences not found', 404);
  }

  return updated;
}