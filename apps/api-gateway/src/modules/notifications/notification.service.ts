import { AppError } from '../../middlewares/error.middleware.js';
import {
  NotificationHistoryModel,
  type NotificationHistoryDocument,
} from '../../models/notification-history.model.js';
import {
  NotificationModel,
  type NotificationDocument,
} from '../../models/notification.model.js';
import { UserModel } from '../../models/user.model.js';
import type { UserNotificationsQuery } from './notification.validator.js';

export async function getNotificationWithHistory(notificationId: string): Promise<{
  notification: NotificationDocument;
  history: NotificationHistoryDocument[];
}> {
  const notification = await NotificationModel.findById(notificationId).lean();
  if (!notification) {
    throw new AppError('Notification not found', 404);
  }

  const history = await NotificationHistoryModel.find({ notificationId })
    .sort({ createdAt: 1 })
    .lean();

  return { notification, history };
}

export async function getUserNotifications(
  userId: string,
  query: UserNotificationsQuery,
): Promise<{
  items: NotificationDocument[];
  pagination: { page: number; limit: number; total: number };
}> {
  const userExists = await UserModel.exists({ _id: userId });
  if (!userExists) {
    throw new AppError('User not found', 404);
  }

  const filter: Record<string, unknown> = { userId };
  if (query.status) filter.status = query.status;
  if (query.channel) filter.channel = query.channel;
  if (query.priority) filter.priority = query.priority;

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    NotificationModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    NotificationModel.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page: query.page, limit: query.limit, total },
  };
}

interface CountBucket {
  _id: string;
  count: number;
}

function toCountMap(buckets: CountBucket[]): Record<string, number> {
  return Object.fromEntries(buckets.map((b) => [b._id, b.count]));
}

//
export async function getNotificationStats(): Promise<{
  total: number;
  byStatus: Record<string, number>;
  byChannel: Record<string, number>;
  byPriority: Record<string, number>;
}> {
  const [total, statusBuckets, channelBuckets, priorityBuckets] =
    await Promise.all([
      NotificationModel.countDocuments(),
      NotificationModel.aggregate<CountBucket>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      NotificationModel.aggregate<CountBucket>([
        { $group: { _id: '$channel', count: { $sum: 1 } } },
      ]),
      NotificationModel.aggregate<CountBucket>([
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
    ]);

  return {
    total,
    byStatus: toCountMap(statusBuckets),
    byChannel: toCountMap(channelBuckets),
    byPriority: toCountMap(priorityBuckets),
  };
}
