import type { NextFunction, Request, Response } from 'express';
import { createLogger } from '@notification-system/shared';
import { ZodError } from 'zod';

const logger = createLogger('api-gateway');

export class AppError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'AppError';
  }
}

export function errorMiddleware(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: err.flatten().fieldErrors,
    });
    return;
  }

  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const message = err.message || 'Internal Server Error';

  logger.error('Request failed', { statusCode, error: message });

  res.status(statusCode).json({
    success: false,
    message,
  });
}