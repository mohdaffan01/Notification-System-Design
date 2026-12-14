import type { NextFunction, Request, Response } from 'express';
import { getKafkaConsumerLag } from '../../config/kafka.js';
import { userIdParamSchema } from '../users/user.schema.js';
import {
  getNotificationStats,
  getNotificationWithHistory,
  getUserNotifications,
} from './notification.service.js';
import {
  notificationIdParamSchema,
  userNotificationsQuerySchema,
} from './notification.validator.js';

export async function getNotificationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = notificationIdParamSchema.parse(req.params);
    const result = await getNotificationWithHistory(id);

    res.status(200).json({
      success: true,
      message: 'Notification retrieved successfully',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getUserNotificationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { id } = userIdParamSchema.parse(req.params);
    const query = userNotificationsQuerySchema.parse(req.query);
    const result = await getUserNotifications(id, query);

    res.status(200).json({
      success: true,
      message: 'User notifications retrieved successfully',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getNotificationStatsHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const stats = await getNotificationStats();

    res.status(200).json({
      success: true,
      message: 'Notification delivery statistics retrieved',
      data: stats,
    });
  } catch (err) {
    next(err);
  }
}

export async function getKafkaLagHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const report = await getKafkaConsumerLag();

    res.status(200).json({
      success: true,
      message: 'Kafka consumer lag retrieved',
      data: report,
    });
  } catch (err) {
    next(err);
  }
}
