import {
  KAFKA_TOPICS,
  NOTIFICATION_CHANNELS,
} from '@notification-system/shared';
import {
  startChannelWorker,
  type WorkerHandle,
} from '../common/worker.runner.js';
import { sendEmail } from './email.provider.js';

export async function startEmailWorker(): Promise<WorkerHandle> {
  return startChannelWorker({
    workerName: 'EmailWorker',
    topic: KAFKA_TOPICS.EMAIL,
    groupId: 'email-worker-group',
    channel: NOTIFICATION_CHANNELS.EMAIL,
    deliver: sendEmail,
  });
}