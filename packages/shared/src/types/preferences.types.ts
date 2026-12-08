import type { NotificationCategory } from '../constants/events.constants.js';

export interface PreferredNotificationTime {
  enabled: boolean;
  startTime: string; // HH:mm (24-hour format, e.g. "09:00")
  endTime: string;   // HH:mm (24-hour format, e.g. "21:00")
  timezone: string;  // IANA timezone, e.g. "Asia/Kolkata" or "UTC"
}

export type CategoryPreferences = Record<NotificationCategory, boolean>;

export interface UserNotificationPreference {
  userId: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  digestEnabled: boolean;
  isMuted: boolean;
  categories: CategoryPreferences;
  preferredTime: PreferredNotificationTime;
}