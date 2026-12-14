import { Router } from 'express';
import {
  getKafkaLagHandler,
  getNotificationHandler,
  getNotificationStatsHandler,
} from './notification.controller.js';

export const notificationRoutes: Router = Router();

// Register /stats and /lag before /:id so they are not treated as ObjectId params
notificationRoutes.get('/stats', getNotificationStatsHandler);
notificationRoutes.get('/lag', getKafkaLagHandler);
notificationRoutes.get('/:id', getNotificationHandler);
