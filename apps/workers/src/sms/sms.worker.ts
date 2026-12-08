import {
  KAFKA_TOPICS,
  NOTIFICATION_CHANNELS,
} from '@notification-system/shared';
import {
  startChannelWorker,
  type WorkerHandle,
} from '../common/worker.runner.js';
import { sendSms } from './sms.provider.js';

export async function startSmsWorker(): Promise<WorkerHandle> {
  return startChannelWorker({
    workerName: 'SmsWorker',
    topic: KAFKA_TOPICS.SMS,
    groupId: 'sms-worker-group',
    channel: NOTIFICATION_CHANNELS.SMS,
    deliver: sendSms,
  });
}