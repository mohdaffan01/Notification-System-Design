import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  EVENT_TYPES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_PRIORITIES,
  NOTIFICATION_STATUSES,
  type EventType,
  type NotificationCategory,
  type NotificationChannel,
  type NotificationPriority,
  type NotificationStatus,
  type ProviderResponse,
} from '@notification-system/shared';

export interface NotificationDocument extends Document {
  eventId: string;
  userId: Types.ObjectId;
  eventType: EventType;
  category: NotificationCategory;
  channel: NotificationChannel;
  priority: NotificationPriority;
  status: NotificationStatus;
  title: string;
  body: string;
  isRead: boolean;
  retryCount: number;
  providerResponse?: ProviderResponse;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<NotificationDocument>(
  {
    eventId: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    eventType: {
      type: String,
      enum: Object.values(EVENT_TYPES),
      required: true,
    },
    category: {
      type: String,
      enum: Object.values(NOTIFICATION_CATEGORIES),
      required: true,
    },
    channel: {
      type: String,
      enum: Object.values(NOTIFICATION_CHANNELS),
      required: true,
    },
    priority: {
      type: String,
      enum: Object.values(NOTIFICATION_PRIORITIES),
      default: NOTIFICATION_PRIORITIES.MEDIUM,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(NOTIFICATION_STATUSES),
      default: NOTIFICATION_STATUSES.PENDING,
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    retryCount: { type: Number, default: 0 },
    providerResponse: { type: Schema.Types.Mixed },
  },
  {
    collection: 'notifications',
    timestamps: true,
  },
);

notificationSchema.index({ eventId: 1, channel: 1 }, { unique: true });
notificationSchema.index({ userId: 1, channel: 1, isRead: 1, createdAt: -1 });

export const NotificationModel = mongoose.model<NotificationDocument>(
  'Notification',
  notificationSchema,
);
