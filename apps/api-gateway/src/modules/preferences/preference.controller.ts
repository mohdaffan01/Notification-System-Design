import type { NextFunction, Request, Response } from 'express';
import { userIdParamSchema } from '../users/user.schema.js';
import {
  getPreferencesByUserId,
  updatePreferencesByUserId,
} from './preference.service.js';
import { updatePreferenceSchema } from './preference.validator.js';

export async function getPreferencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const preferences = await getPreferencesByUserId(id);

    res.status(200).json({
      success: true,
      message: 'Preferences retrieved successfully',
      data: preferences,
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePreferencesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const body = updatePreferenceSchema.parse(req.body);
    const updated = await updatePreferencesByUserId(id, body);

    res.status(200).json({
      success: true,
      message: 'Preferences updated successfully',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}
