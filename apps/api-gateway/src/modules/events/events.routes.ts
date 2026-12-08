import { Router } from 'express';
import { publishEventHandler } from './events.controller.js';

export const eventRoutes : Router = Router();

eventRoutes.post('/', publishEventHandler);