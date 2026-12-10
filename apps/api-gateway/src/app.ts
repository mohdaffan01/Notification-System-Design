import express, { type Express } from 'express';
import { errorMiddleware } from './middlewares/error.middleware.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { eventRoutes } from './modules/events/events.routes.js';
import { notificationRoutes } from './modules/notifications/notification.routes.js';
import { userRoutes } from './modules/users/user.routes.js';

export function createApp(): Express {
  const app = express();

  app.use(express.json());

  // Routes
  app.use('/api/health', healthRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/users', userRoutes);

  // Central Error Handler (hamesha routes ke baad)
  app.use(errorMiddleware);

  return app;
}