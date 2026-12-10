import type {
  EventType,
  NotificationCategory,
  NotificationChannel,
  NotificationPriority,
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
  priority: NotificationPriority;
  recipient: string;
  title: string;
  body: string;
  retryCount: number;
}

export interface ProviderResponse {
  provider: string;
  mode?: string;
  messageId?: string;
  error?: string;
}