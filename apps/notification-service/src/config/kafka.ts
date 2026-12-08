import { ensureTopicsExist } from '../kafka/admin.js';
import { connectConsumer, disconnectConsumer } from '../kafka/consumer.js';
import { connectProducer, disconnectProducer } from '../kafka/producer.js';

export async function connectKafka(): Promise<void> {
  await ensureTopicsExist();//this will create all required topics if not exist
  await connectProducer();
  await connectConsumer();
}

export async function disconnectKafka(): Promise<void> {
  await disconnectConsumer();
  await disconnectProducer();
}
