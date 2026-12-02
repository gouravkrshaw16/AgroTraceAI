import { Request, Response, NextFunction } from 'express';
import { EnvironmentConfigurationError } from '../config/env.ts';
import { isDatabaseConnectionError } from '../../../src/db/index.ts';

export function apiNotFoundHandler(req: Request, res: Response, next: NextFunction) {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  return next();
}

export function globalErrorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof EnvironmentConfigurationError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  const errObj = err as { type?: string; status?: number; statusCode?: number; message?: string };

  if (errObj?.type === 'entity.parse.failed' || (err instanceof SyntaxError && errObj?.status === 400)) {
    return res.status(400).json({ error: 'Malformed JSON request body.' });
  }

  if (errObj?.type === 'entity.too.large' || errObj?.status === 413) {
    return res.status(413).json({ error: 'Request payload exceeds the maximum allowed size.' });
  }

  if (isDatabaseConnectionError(err)) {
    console.error(`Database unavailable during ${req.method} ${req.originalUrl}:`, errObj?.message || err);
    return res.status(503).json({
      error: 'Database service is temporarily unavailable. Please try again shortly.',
    });
  }

  console.error(`Unhandled error on ${req.method} ${req.originalUrl}:`, err);
  return res.status(500).json({
    error: 'An unexpected server error occurred. Please try again.',
  });
}
