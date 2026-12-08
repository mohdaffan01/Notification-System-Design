import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  EVENT_TYPES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  type EventType,
  type NotificationCategory,
  type NotificationChannel,
} from '@notification-system/shared';

export type NotificationStatus =
  | 'PENDING'
  | 'RETRYING'
  | 'SENT'
  | 'FAILED'
  | 'DLQ'
  | 'SKIPPED';

export interface NotificationDocument extends Document {
  eventId: string;
  userId: Types.ObjectId;
  eventType: EventType;
  category: NotificationCategory;
  channel: NotificationChannel;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: NotificationStatus;
  title: string;
  body: string;
  isRead: boolean;
  retryCount: number;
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
      enum: ['HIGH', 'MEDIUM', 'LOW'],
      default: 'MEDIUM',
      required: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'RETRYING', 'SENT', 'FAILED', 'DLQ', 'SKIPPED'],
      default: 'PENDING',
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    retryCount: { type: Number, default: 0 },
  },
  {
    collection: 'notifications',
    timestamps: true,
  },
);

// Idempotency guard against duplicate Kafka deliveries
notificationSchema.index({ eventId: 1, channel: 1 }, { unique: true });

export const NotificationModel = mongoose.model<NotificationDocument>(
  'Notification',
  notificationSchema,
);