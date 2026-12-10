import { NOTIFICATION_CHANNELS } from '@notification-system/shared';
import {
  startChannelWorker,
  type WorkerHandle,
} from '../common/worker.runner.js';
import { sendSms } from './sms.provider.js';

export async function startSmsWorker(): Promise<WorkerHandle> {
  return startChannelWorker({
    workerName: 'SmsWorker',
    groupIdPrefix: 'sms-worker',
    channel: NOTIFICATION_CHANNELS.SMS,
    deliver: sendSms,
  });
}