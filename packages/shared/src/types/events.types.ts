import type {
  EventType,
  NotificationCategory,
  NotificationChannel,
} from '../constants/events.constants.js';

export interface NotificationEvent<T = Record<string, unknown>> {
  eventId: string;
  type: EventType;
  timestamp: string;
  payload: T;
}

export interface ChannelJob {
  notificationId: string;
  eventId: string;
  userId: string;
  category: NotificationCategory;
  channel: NotificationChannel;
  recipient: string;
  title: string;
  body: string;
  retryCount: number;
}