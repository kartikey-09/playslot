import type { ExecutionContext } from '@nestjs/common';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import type { Request } from 'express';

const MINUTE_MS = 60_000;

const pathOf = (context: ExecutionContext) => context.switchToHttp().getRequest<Request>().path;
const isPasswordRoute = (context: ExecutionContext) => /^\/api\/auth\/(login|register)\/?$/i.test(pathOf(context));
const isGuestRoute = (context: ExecutionContext) => /^\/api\/auth\/guest\/?$/i.test(pathOf(context));

// ponytail: counters live in this process, so N instances allow N times the limit. Use a shared store when scaling out.
export const rateLimits = (enabled: boolean): ThrottlerModuleOptions => ({
  // Used only by limits without their own `skipIf`.
  skipIf: () => !enabled,
  throttlers: [
    {
      name: 'default',
      limit: 300,
      ttl: MINUTE_MS,
      // The library counts per route unless told otherwise. This limit is per IP over all routes.
      generateKey: (_context, ip) => `all:${ip}`,
    },
    {
      // Without this, a new email would bring a new allowance.
      name: 'credentialsPerIp',
      limit: 30,
      ttl: MINUTE_MS,
      skipIf: (context) => !enabled || !(isPasswordRoute(context) || isGuestRoute(context)),
      generateKey: (_context, ip) => `credentials:${ip}`,
    },
    {
      name: 'credentials',
      limit: 10,
      ttl: MINUTE_MS,
      skipIf: (context) => !enabled || !isPasswordRoute(context),
      // Runs before validation, so the email can be anything.
      getTracker: (req) => {
        const email: unknown = req.body?.email;
        return `${req.ip}|${typeof email === 'string' ? email.trim().toLowerCase() : ''}`;
      },
    },
  ],
});
