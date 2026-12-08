import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type {
    CategoryPreferences,
    PreferredNotificationTime,
} from '@notification-system/shared';

export interface NotificationPreferenceDocument extends Document {
    userId: Types.ObjectId;
    emailEnabled: boolean;
    smsEnabled: boolean;
    inAppEnabled: boolean;
    digestEnabled: boolean;
    isMuted: boolean;
    categories: CategoryPreferences;
    preferredTime: PreferredNotificationTime;
    createdAt: Date;
    updatedAt: Date;
}

const categoryPreferencesSchema = new Schema<CategoryPreferences>(
    {
        TRANSACTIONAL: { type: Boolean, required: true, default: true },
        PROMOTIONAL: { type: Boolean, required: true, default: true },
    },
    { _id: false },
);

const preferredTimeSchema = new Schema<PreferredNotificationTime>(
    {
        enabled: { type: Boolean, required: true, default: false },
        startTime: { type: String, required: true, default: '09:00' },
        endTime: { type: String, required: true, default: '21:00' },
        timezone: { type: String, required: true, default: 'UTC' },
    },
    { _id: false },
);

const notificationPreferenceSchema = new Schema<NotificationPreferenceDocument>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            unique: true,
        },
        emailEnabled: { type: Boolean, required: true, default: true },
        smsEnabled: { type: Boolean, required: true, default: false },
        inAppEnabled: { type: Boolean, required: true, default: true },
        digestEnabled: { type: Boolean, required: true, default: false },
        isMuted: { type: Boolean, required: true, default: false },
        categories: {
            type: categoryPreferencesSchema,
            required: true,
            default: () => ({ TRANSACTIONAL: true, PROMOTIONAL: true }),
        },
        preferredTime: {
            type: preferredTimeSchema,
            required: true,
            default: () => ({
                enabled: false,
                startTime: '09:00',
                endTime: '21:00',
                timezone: 'UTC',
            }),
        },
    },
    {
        collection: 'notification_preferences',
        timestamps: true,
    },
);

export const NotificationPreferenceModel =
    mongoose.model<NotificationPreferenceDocument>(
        'NotificationPreference',
        notificationPreferenceSchema,
    );