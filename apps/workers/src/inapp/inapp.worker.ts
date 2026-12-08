import {
  KAFKA_TOPICS,
  NOTIFICATION_CHANNELS,
} from '@notification-system/shared';
import {
  startChannelWorker,
  type WorkerHandle,
} from '../common/worker.runner.js';
import { deliverInApp } from './inapp.provider.js';

export async function startInAppWorker(): Promise<WorkerHandle> {
  return startChannelWorker({
    workerName: 'InAppWorker',
    topic: KAFKA_TOPICS.IN_APP,
    groupId: 'inapp-worker-group',
    channel: NOTIFICATION_CHANNELS.IN_APP,
    deliver: deliverInApp,
  });
}