import { Router } from 'express';
import { getHealthStatus } from './health.controller.js';

export const healthRoutes: Router = Router();

healthRoutes.get('/', getHealthStatus);