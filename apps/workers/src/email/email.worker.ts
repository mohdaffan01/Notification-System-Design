import { NOTIFICATION_CHANNELS } from '@notification-system/shared';
import {
  startChannelWorker,
  type WorkerHandle,
} from '../common/worker.runner.js';
import { sendEmail } from './email.provider.js';

export async function startEmailWorker(): Promise<WorkerHandle> {
  return startChannelWorker({
    workerName: 'EmailWorker',
    groupIdPrefix: 'email-worker',
    channel: NOTIFICATION_CHANNELS.EMAIL,
    deliver: sendEmail,
  });
}