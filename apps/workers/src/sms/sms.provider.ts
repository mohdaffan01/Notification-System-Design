import type { ChannelJob, ProviderResponse } from '@notification-system/shared';
import { env } from '../config/env.js';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendSms(job: ChannelJob): Promise<ProviderResponse> {
  // Simulate external SMS gateway latency
  await sleep(50);

  // Optional failure simulation for testing exponential backoff retries & DLQ
  if (env.simulateSmsFail) {
    throw new Error('Simulated SMS provider failure');
  }

  const simulatedMessageId = `sms_${Date.now()}_${job.notificationId.slice(-6)}`;
  console.log(
    `[SMS Provider (Simulated)] Sent to=${job.recipient} message="${job.title}: ${job.body}" messageId=${simulatedMessageId}`,
  );

  return {
    provider: 'simulated-sms',
    mode: 'mock',
    messageId: simulatedMessageId,
  };
}