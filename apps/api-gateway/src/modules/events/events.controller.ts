import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { createLogger } from '@notification-system/shared';
import { publishNotificationEvent } from '../../config/kafka.js';
import { publishEventSchema } from './events.schema.js';

const logger = createLogger('api-gateway');

export async function publishEventHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = publishEventSchema.parse(req.body);

    const event = {
      eventId: crypto.randomUUID(),
      type: parsed.type,
      timestamp: new Date().toISOString(),
      payload: parsed.payload,
    };

    await publishNotificationEvent(event);

    logger.info('Event published', {
      eventId: event.eventId,
      eventType: event.type,
      userId: event.payload.userId,
    });

    res.status(202).json({
      success: true,
      message: 'Event published to Kafka',
      event,
    });
  } catch (err) {
    next(err);
  }
}