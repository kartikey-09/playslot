import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { tooManyRequests } from './errors.js';

/** Groups IPv6 addresses by network, because one client owns a whole range. */
const ipOf = (req) => ipKeyGenerator(req.ip ?? '');

// ponytail: counters live in this process, so N instances allow N times the limit. Use a shared store when scaling out.
const perMinute = (limit, config, keyGenerator) =>
  rateLimit({
    limit,
    windowMs: 60_000,
    keyGenerator,
    skip: (req) => !config.rateLimit || req.isInternal,
    handler: (_req, _res, next) => next(tooManyRequests()),
    legacyHeaders: true,
    standardHeaders: false,
    // Its warnings are plain text, and the log is JSON.
    validate: false,
  });

export const createRateLimits = (config) => ({
  /** One budget for everything an address asks of the API. */
  general: perMinute(300, config, ipOf),
  /** Pages have their own, so that moving around the site does not use up the API budget. */
  pages: perMinute(300, config, ipOf),
  /** Without this, a new email would bring a new allowance. */
  credentialsPerIp: perMinute(30, config, ipOf),
  // Runs before validation, so the email can be anything.
  credentials: perMinute(10, config, (req) => {
    const email = req.body?.email;
    return `${ipOf(req)}|${typeof email === 'string' ? email.trim().toLowerCase() : ''}`;
  }),
});
