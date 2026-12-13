export const NOTIFICATION_TOPIC = 'notification-events' as const;

export const KAFKA_TOPICS = {
  EVENTS: 'notification-events',
  EMAIL_HIGH: 'notification-email-high',
  EMAIL_MEDIUM: 'notification-email-medium',
  EMAIL_LOW: 'notification-email-low',
  SMS_HIGH: 'notification-sms-high',
  SMS_MEDIUM: 'notification-sms-medium',
  SMS_LOW: 'notification-sms-low',
  IN_APP_HIGH: 'notification-inapp-high',
  IN_APP_MEDIUM: 'notification-inapp-medium',
  IN_APP_LOW: 'notification-inapp-low',
  DLQ: 'notification-dlq',
} as const;

export const EVENT_TYPES = { //there is no chance for typo
  USER_REGISTERED: 'USER_REGISTERED',
  ORDER_PLACED: 'ORDER_PLACED',
  PAYMENT_SUCCESSFUL: 'PAYMENT_SUCCESSFUL',
  PASSWORD_RESET: 'PASSWORD_RESET',
  PROMOTIONAL_OFFER: 'PROMOTIONAL_OFFER',
  // Internal scheduler event emitted when a user's digest batch is flushed
  DIGEST_READY: 'DIGEST_READY',
} as const; //by the help of as const these values are literal and readonly

export type EventType = (typeof EVENT_TYPES)[keyof typeof EVENT_TYPES];

export const NOTIFICATION_CHANNELS = {
  EMAIL: 'EMAIL',
  SMS: 'SMS',
  IN_APP: 'IN_APP',
} as const;

export type NotificationChannel =
  (typeof NOTIFICATION_CHANNELS)[keyof typeof NOTIFICATION_CHANNELS];

export const NOTIFICATION_CATEGORIES = {
  TRANSACTIONAL: 'TRANSACTIONAL',
  PROMOTIONAL: 'PROMOTIONAL',
} as const;

export type NotificationCategory =
  (typeof NOTIFICATION_CATEGORIES)[keyof typeof NOTIFICATION_CATEGORIES];

export const EVENT_CATEGORY_MAP: Record<EventType, NotificationCategory> = {
  USER_REGISTERED: NOTIFICATION_CATEGORIES.TRANSACTIONAL,
  ORDER_PLACED: NOTIFICATION_CATEGORIES.TRANSACTIONAL,
  PAYMENT_SUCCESSFUL: NOTIFICATION_CATEGORIES.TRANSACTIONAL,
  PASSWORD_RESET: NOTIFICATION_CATEGORIES.TRANSACTIONAL,
  PROMOTIONAL_OFFER: NOTIFICATION_CATEGORIES.PROMOTIONAL,
  DIGEST_READY: NOTIFICATION_CATEGORIES.PROMOTIONAL,
};

export const NOTIFICATION_PRIORITIES = {
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW',
} as const;

export type NotificationPriority =
  (typeof NOTIFICATION_PRIORITIES)[keyof typeof NOTIFICATION_PRIORITIES];

export const NOTIFICATION_STATUSES = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  RETRYING: 'RETRYING',
  SENT: 'SENT',
  FAILED: 'FAILED',
  DLQ: 'DLQ',
  SKIPPED: 'SKIPPED',
} as const;

export type NotificationStatus =
  (typeof NOTIFICATION_STATUSES)[keyof typeof NOTIFICATION_STATUSES];

  export const CHANNEL_PRIORITY_TOPICS: Record<
  NotificationChannel,
  Record<NotificationPriority, string>
> = {
  EMAIL: {
    HIGH: KAFKA_TOPICS.EMAIL_HIGH,
    MEDIUM: KAFKA_TOPICS.EMAIL_MEDIUM,
    LOW: KAFKA_TOPICS.EMAIL_LOW,
  },
  SMS: {
    HIGH: KAFKA_TOPICS.SMS_HIGH,
    MEDIUM: KAFKA_TOPICS.SMS_MEDIUM,
    LOW: KAFKA_TOPICS.SMS_LOW,
  },
  IN_APP: {
    HIGH: KAFKA_TOPICS.IN_APP_HIGH,
    MEDIUM: KAFKA_TOPICS.IN_APP_MEDIUM,
    LOW: KAFKA_TOPICS.IN_APP_LOW,
  },
};

export function getChannelPriorityTopic(
  channel: NotificationChannel,
  priority: NotificationPriority,
): string {
  return CHANNEL_PRIORITY_TOPICS[channel][priority];
}