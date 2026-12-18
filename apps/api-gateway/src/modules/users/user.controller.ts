import type { NextFunction, Request, Response } from 'express';
import { createUserSchema, userIdParamSchema } from './user.schema.js';
import {
  createUserWithDefaults,
  getUserOnlineStatus,
  getUserWithPreferences,
  markUserOffline,
  recordUserHeartbeat,
} from './user.service.js';

export async function createUserHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = createUserSchema.parse(req.body);
    const result = await createUserWithDefaults(body);

    res.status(201).json({
      success: true,
      message: 'User created with default notification preferences',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getUserHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const result = await getUserWithPreferences(id);

    res.status(200).json({
      success: true,
      message: 'User retrieved successfully',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

//mark online in redis
export async function heartbeatHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const status = await recordUserHeartbeat(id);

    res.status(200).json({
      success: true,
      message: 'User presence updated',
      data: status,
    });
  } catch (err) {
    next(err);
  }
}

export async function offlineHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const status = await markUserOffline(id);

    res.status(200).json({
      success: true,
      message: 'User marked offline',
      data: status,
    });
  } catch (err) {
    next(err);
  }
}

export async function getStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const status = await getUserOnlineStatus(id);

    res.status(200).json({
      success: true,
      message: 'User presence fetched',
      data: status,
    });
  } catch (err) {
    next(err);
  }
}