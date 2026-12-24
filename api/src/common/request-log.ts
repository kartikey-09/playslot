import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

declare module 'express-serve-static-core' {
  interface Request {
    requestId: string;
  }
}

const logger = new Logger('http');

export function requestLog(req: Request, res: Response, next: NextFunction) {
  const started = performance.now();
  // The query string can hold an email or phone number (admin search), so only the path is logged.
  const { method, path } = req;
  req.requestId = randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  res.on('finish', () => {
    logger.log({ requestId: req.requestId, method, path, status: res.statusCode, ms: Math.round(performance.now() - started) });
  });
  next();
}
