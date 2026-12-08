import { Router } from 'express';
import {
  getPreferencesHandler,
  updatePreferencesHandler,
} from './preference.controller.js';

export const preferenceRoutes: Router = Router({ mergeParams: true });

preferenceRoutes.get('/', getPreferencesHandler);
preferenceRoutes.patch('/', updatePreferencesHandler);
