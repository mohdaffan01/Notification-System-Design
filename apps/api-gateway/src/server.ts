import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { connectKafkaProducer, disconnectKafkaProducer } from './config/kafka.js';
import { connectRedis, disconnectRedis } from './config/redis.js';

async function startServer(): Promise<void> {
  await connectDatabase();
  await connectRedis();//connect redis
  await connectKafkaProducer();//connect kafka producer

  //Graceful shutdown OS signals listener
  process.on('SIGINT', async () => { //Signal Interrupt when ctrl+c is pressed
    await disconnectRedis();
    await disconnectKafkaProducer();
    process.exit(0);
  });
  process.on('SIGTERM', async () => { //Signal Terminate when kill command or docker stop is executed
    await disconnectRedis();
    await disconnectKafkaProducer();
    process.exit(0);
  });

  const app = createApp(); //create app all api end points
  app.listen(env.port, () => {
    console.log(`API Gateway running on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {  
  console.error('Failed to start server:', err);
  process.exit(1);
});