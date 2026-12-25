import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import cookieParser from 'cookie-parser';
import express, { Router } from 'express';
import helmet from 'helmet';
import { adminRoutes } from './admin/admin.routes.js';
import { authRoutes } from './auth/auth.routes.js';
import { bookingRoutes } from './bookings/bookings.routes.js';
import { createDb } from './common/db.js';
import { ApiError, errorHandler } from './common/errors.js';
import { silentLogger } from './common/log.js';
import { createRateLimits } from './common/rate-limits.js';
import { requestLog } from './common/request-log.js';
import { limitPages, markInternal, startWebApp, webPages } from './common/web-app.js';
import { venueRoutes } from './venues/venues.routes.js';

/** `logger` is false for no output. */
export async function createApp(config, logger) {
  const log = logger || silentLogger;
  const db = createDb(config, log);
  const web = config.webDir ? await startWebApp(config.webDir, config.port) : null;
  const limits = createRateLimits(config);

  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(requestLog(log), securityHeaders(), markInternal(web));
  app.use('/api', apiRoutes(db, config, limits));
  if (web) app.use(limitPages(limits.pages), webPages(web));
  app.use(errorHandler(log));

  const server = createServer(app);
  return {
    getHttpServer: () => server,
    async listen(port, host) {
      server.listen(port, host);
      await once(server, 'listening');
    },
    async close() {
      if (server.listening) await new Promise((done) => server.close(done));
      await web?.close();
      await db.close();
    },
  };
}

function securityHeaders() {
  const headers = helmet({
    contentSecurityPolicy: {
      directives: {
        scriptSrc: ["'self'", (_req, res) => `'nonce-${res.locals.nonce}'`],
        imgSrc: ["'self'", 'https:', 'data:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'"],
        // Local use is plain http.
        upgradeInsecureRequests: null,
      },
    },
  });
  return (req, res, next) => {
    res.locals.nonce = randomBytes(16).toString('base64');
    headers(req, res, next);
  };
}

const ANY_PATH = '/{*path}';

function unknownPath() {
  throw new ApiError('NOT_FOUND', 'Not found.');
}

function apiRoutes(db, config, limits) {
  const api = Router();
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // JSON only. A browser sends a form to another site without asking, which would allow a forged login.
  api.use(express.json({ limit: '100kb' }), cookieParser());

  // Express would answer OPTIONS by itself with the list of methods.
  api.options(ANY_PATH, unknownPath);

  api.get('/health', async (_req, res) => {
    await db.query('SELECT 1').catch(() => {
      throw new ApiError('INTERNAL', 'The database is not reachable.', undefined, 503);
    });
    res.json({ status: 'ok' });
  });

  api.use(limits.general);
  api.use('/auth', authRoutes(db, config, limits));
  api.use('/venues', venueRoutes(db));
  api.use('/bookings', bookingRoutes(db));
  api.use('/admin', adminRoutes(db));
  api.all(ANY_PATH, unknownPath);
  return api;
}
