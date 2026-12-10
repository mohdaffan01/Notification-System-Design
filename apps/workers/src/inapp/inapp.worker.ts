import { NOTIFICATION_CHANNELS } from '@notification-system/shared';
import { startChannelWorker, type WorkerHandle, } from '../common/worker.runner.js';
import { deliverInApp } from './inapp.provider.js';

export async function startInAppWorker(): Promise<WorkerHandle> {
  return startChannelWorker({
    workerName: 'InAppWorker',
    groupIdPrefix: 'inapp-worker',
    channel: NOTIFICATION_CHANNELS.IN_APP,
    deliver: deliverInApp,
  });
}