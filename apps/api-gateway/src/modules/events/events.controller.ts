import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { publishNotificationEvent } from '../../config/kafka.js';
import { publishEventSchema } from './events.schema.js';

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

    res.status(202).json({
      success: true,
      message: 'Event published to Kafka',
      event,
    });
  } catch (err) {
    next(err);
  }
}