import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_STATUSES,
  type NotificationChannel,
  type NotificationStatus,
  type ProviderResponse,
} from '@notification-system/shared';

export interface NotificationHistoryDocument extends Document {
  notificationId: Types.ObjectId;
  eventId: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  attempt: number;
  providerResponse?: ProviderResponse;
  errorReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const notificationHistorySchema = new Schema<NotificationHistoryDocument>(
  {
    notificationId: {
      type: Schema.Types.ObjectId,
      ref: 'Notification',
      required: true,
    },
    eventId: { type: String, required: true },
    channel: {
      type: String,
      enum: Object.values(NOTIFICATION_CHANNELS),
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(NOTIFICATION_STATUSES),
      required: true,
    },
    attempt: { type: Number, required: true, default: 0 },
    providerResponse: { type: Schema.Types.Mixed },
    errorReason: { type: String },
  },
  {
    collection: 'notification_history',
    timestamps: true,
  },
);

notificationHistorySchema.index({ notificationId: 1, createdAt: -1 });

export const NotificationHistoryModel =
  mongoose.model<NotificationHistoryDocument>(
    'NotificationHistory',
    notificationHistorySchema,
  );
