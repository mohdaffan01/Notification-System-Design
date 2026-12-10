import type { ChannelJob, ProviderResponse } from '@notification-system/shared';
import { NotificationModel } from '../models/notification.model.js';

export async function deliverInApp(job: ChannelJob): Promise<ProviderResponse> {
  const updated = await NotificationModel.findByIdAndUpdate(
    job.notificationId,
    { isRead: false },
    {returnDocument : 'after'},
  );//returnDocument : 'before' -> return the old value of document

  if (!updated) {
    throw new Error(
      `Notification record not found for In-App delivery: ${job.notificationId}`,
    );
  }

  console.log(
    `[In-App Provider] Delivered to userId=${job.userId} title="${job.title}" (isRead=false)`,
  );

  return {
    provider: 'mongodb-inapp',
    mode: 'database',
    messageId: String(updated._id),
  };
}
