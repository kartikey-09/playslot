import { randomUUID } from 'node:crypto';

export const requestLog = (logger) => (req, res, next) => {
  const started = performance.now();
  // The query string can hold an email or phone number (admin search), so only the path is logged.
  const { method, path } = req;
  req.requestId = randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  res.on('finish', () => {
    const ms = Math.round(performance.now() - started);
    logger.log({ requestId: req.requestId, method, path, status: res.statusCode, ms }, 'http');
  });
  next();
};
