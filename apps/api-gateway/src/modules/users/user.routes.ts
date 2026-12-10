import { Router } from 'express';
import { getUserNotificationsHandler } from '../notifications/notification.controller.js';
import { preferenceRoutes } from '../preferences/preference.routes.js';
import {
  createUserHandler,
  getStatusHandler,
  getUserHandler,
  heartbeatHandler,
  offlineHandler,
} from './user.controller.js';

export const userRoutes: Router = Router();

userRoutes.post('/', createUserHandler);
userRoutes.get('/:id', getUserHandler);
userRoutes.get('/:id/notifications', getUserNotificationsHandler);
userRoutes.post('/:id/heartbeat', heartbeatHandler);
userRoutes.post('/:id/offline', offlineHandler);
userRoutes.get('/:id/status', getStatusHandler);

// Nested preferences routes: /api/users/:id/preferences
userRoutes.use('/:id/preferences', preferenceRoutes);