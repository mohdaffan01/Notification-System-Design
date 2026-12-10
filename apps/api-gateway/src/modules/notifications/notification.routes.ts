import { Router } from 'express';
import {
  getNotificationHandler,
  getNotificationStatsHandler,
} from './notification.controller.js';

export const notificationRoutes: Router = Router();

// Register /stats before /:id so "stats" is not treated as an ObjectId param
notificationRoutes.get('/stats', getNotificationStatsHandler);
notificationRoutes.get('/:id', getNotificationHandler);
