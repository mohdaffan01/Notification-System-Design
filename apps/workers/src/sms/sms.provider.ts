import type { ChannelJob } from '@notification-system/shared';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendSms(job: ChannelJob): Promise<void> {
  // Simulate external SMS gateway latency
  await sleep(50);

  const simulatedMessageId = `sms_${Date.now()}_${job.notificationId.slice(-6)}`;
  console.log(
    `[SMS Provider (Simulated)] Sent to=${job.recipient} message="${job.title}: ${job.body}" messageId=${simulatedMessageId}`,
  );
}