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

// Payload published to notification-dlq when a worker exhausts all retries
export interface WorkerDlqPayload {
  source: 'worker';
  job: ChannelJob;
  errorReason: string;
  failedAt: string;
}

// Item pushed to Redis list digest:pending:{userId} for LOW priority batching
export interface DigestPendingItem {
  eventId: string;
  eventType: EventType;
  category: NotificationCategory;
  title: string;
  body: string;
  createdAt: string;
}