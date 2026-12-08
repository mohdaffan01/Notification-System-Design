export const NOTIFICATION_TOPIC = 'notification-events' as const;

export const KAFKA_TOPICS = {
  EVENTS: 'notification-events',
  EMAIL: 'notification-email',
  SMS: 'notification-sms',
  IN_APP: 'notification-inapp',
  DLQ: 'notification-dlq',
} as const;

export const EVENT_TYPES = { //there is no chance for typo
  USER_REGISTERED: 'USER_REGISTERED',
  ORDER_PLACED: 'ORDER_PLACED',
  PAYMENT_SUCCESSFUL: 'PAYMENT_SUCCESSFUL',
  PASSWORD_RESET: 'PASSWORD_RESET',
  PROMOTIONAL_OFFER: 'PROMOTIONAL_OFFER',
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
};