import { env } from '../config/env.js';
import { consumeTopic } from '../kafka/consumer.js';
import { sendToDlq } from '../kafka/producer.js';
import { incomingEventSchema } from '../routing/event.schema.js';
import { routeNotificationEvent } from '../routing/notification.router.js';

async function handleIncomingMessage(rawValue: string): Promise<void> {//this function will run for every message that is coming in the topic
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawValue);
  } catch {
    await sendToDlq(rawValue, 'Invalid JSON payload');
    return;
  }

  const validation = incomingEventSchema.safeParse(parsedJson);
  if (!validation.success) {
    await sendToDlq(
      rawValue,
      `Schema validation failed: ${validation.error.message}`,
    );
    return;
  }

  try {
    await routeNotificationEvent(validation.data); //  // Saves the validated event to MongoDB and routes it to channel topics
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : 'Unknown routing error';
    console.error(
      `[Consumer] Routing failed for eventId=${validation.data.eventId}:`,
      reason,
    );
    await sendToDlq(rawValue, reason);
  }
}

export async function startNotificationConsumer(): Promise<void> {
  await consumeTopic(env.kafkaTopic, handleIncomingMessage);
}
