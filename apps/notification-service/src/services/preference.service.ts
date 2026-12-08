import {
  EVENT_TYPES,
  NOTIFICATION_CHANNELS,
  type EventType,
  type NotificationCategory,
  type NotificationChannel,
  type PreferredNotificationTime,
  type UserNotificationPreference,
} from '@notification-system/shared';
import { NotificationPreferenceModel } from '../models/notification-preference.model.js';

const DEFAULT_PREFERENCES: Omit<UserNotificationPreference, 'userId'> = {
  emailEnabled: true,
  smsEnabled: false,
  inAppEnabled: true,
  digestEnabled: false,
  isMuted: false,
  categories: {
    TRANSACTIONAL: true,
    PROMOTIONAL: true,
  },
  preferredTime: {
    enabled: false,
    startTime: '09:00',
    endTime: '21:00',
    timezone: 'UTC',
  },
};

export async function getUserPreferences(
  userId: string,
): Promise<Omit<UserNotificationPreference, 'userId'>> {
  const doc = await NotificationPreferenceModel.findOne({ userId }).lean();
  if (!doc) {
    return DEFAULT_PREFERENCES;
  }

  return {
    emailEnabled: doc.emailEnabled,
    smsEnabled: doc.smsEnabled,
    inAppEnabled: doc.inAppEnabled,
    digestEnabled: doc.digestEnabled,
    isMuted: doc.isMuted,
    categories: {
      TRANSACTIONAL: doc.categories?.TRANSACTIONAL ?? true,
      PROMOTIONAL: doc.categories?.PROMOTIONAL ?? true,
    },
    preferredTime: {
      enabled: doc.preferredTime?.enabled ?? false,
      startTime: doc.preferredTime?.startTime ?? '09:00',
      endTime: doc.preferredTime?.endTime ?? '21:00',
      timezone: doc.preferredTime?.timezone ?? 'UTC',
    },
  };
}

function getCurrentTimeInZone(timezone: string): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(new Date());
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

export function isWithinPreferredTime(
  preferredTime: PreferredNotificationTime,
): boolean {
  if (!preferredTime.enabled) {
    return true;
  }

  const now = getCurrentTimeInZone(preferredTime.timezone);
  const { startTime, endTime } = preferredTime;

  // Normal daytime range (e.g. 09:00 -> 21:00)
  if (startTime <= endTime) {
    return now >= startTime && now <= endTime;
  }

  // Overnight range (e.g. 22:00 -> 07:00)
  return now >= startTime || now <= endTime;
}

export interface SmartChannelDecision {
  channels: NotificationChannel[];
  skipReason?: string;
}

export function evaluateSmartChannels(params: {
  eventType: EventType;
  category: NotificationCategory;
  candidateChannels: NotificationChannel[];
  preferences: Omit<UserNotificationPreference, 'userId'>;
  isOnline: boolean;
}): SmartChannelDecision {
  const { eventType, category, candidateChannels, preferences, isOnline } = params;
  const isCriticalSecurity = eventType === EVENT_TYPES.PASSWORD_RESET;

  if (!isCriticalSecurity) {
    if (preferences.isMuted) {
      return { channels: [], skipReason: 'User has globally muted notifications' };
    }

    if (!preferences.categories[category]) {
      return {
        channels: [],
        skipReason: `Category ${category} is disabled in user preferences`,
      };
    }

    if (!isWithinPreferredTime(preferences.preferredTime)) {
      return {
        channels: [],
        skipReason: `Outside preferred notification time (${preferences.preferredTime.startTime}-${preferences.preferredTime.endTime} ${preferences.preferredTime.timezone})`,
      };
    }
  }

  // Filter candidate channels by user's enabled channel flags
  const enabledChannels = candidateChannels.filter((channel) => {
    if (channel === NOTIFICATION_CHANNELS.EMAIL) return preferences.emailEnabled;
    if (channel === NOTIFICATION_CHANNELS.SMS) return preferences.smsEnabled;
    if (channel === NOTIFICATION_CHANNELS.IN_APP) return preferences.inAppEnabled;
    return false;
  });

  if (enabledChannels.length === 0) {
    return {
      channels: [],
      skipReason: 'All eligible channels are disabled in user preferences',
    };
  }

  // Online users prefer IN_APP only (except critical PASSWORD_RESET which still needs Email/SMS)
  if (isOnline && !isCriticalSecurity) {
    if (enabledChannels.includes(NOTIFICATION_CHANNELS.IN_APP)) {
      return { channels: [NOTIFICATION_CHANNELS.IN_APP] };
    }
    // Fallback to enabled external channels if user explicitly turned IN_APP off
    return { channels: enabledChannels };
  }

  // Offline users are routed strictly by their enabled preferences
  // (Exclude IN_APP from immediate worker dispatch when offline if Email/SMS are enabled,
  // or keep only external channels as shown in the Phase 5 routing table)
  const offlineChannels = enabledChannels.filter(
    (ch) => ch !== NOTIFICATION_CHANNELS.IN_APP,
  );

  if (offlineChannels.length === 0) {
    // If only IN_APP is enabled while offline, still keep IN_APP so it reaches inbox
    return { channels: enabledChannels };
  }

  return { channels: offlineChannels };
}