import { type DynamicModule, Global, type LoggerService, Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { CONFIG, Db } from './common/db.js';
import { ErrorFilter } from './common/errors.js';
import { rateLimits } from './common/rate-limits.js';
import { requestLog } from './common/request-log.js';
import { validationPipe } from './common/validation.js';
import { webApp } from './common/web-app.js';
import type { Config } from './config.js';
import { HealthController } from './health.controller.js';
import { VenuesModule } from './venues/venues.module.js';

@Global()
@Module({})
class AppModule {
  static with(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [ThrottlerModule.forRoot(rateLimits(config.rateLimit)), AuthModule, VenuesModule, BookingsModule, AdminModule],
      controllers: [HealthController],
      providers: [{ provide: CONFIG, useValue: config }, Db, { provide: APP_GUARD, useClass: ThrottlerGuard }],
      exports: [CONFIG, Db],
    };
  }
}

export async function createApp(config: Config, logger: LoggerService | false): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(config), { logger, bodyParser: false });
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(requestLog);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          imgSrc: ["'self'", 'https:', 'data:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'"],
          // Local use is plain http.
          upgradeInsecureRequests: null,
        },
      },
    }),
  );
  if (config.webDist) app.use(webApp(config.webDist));
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // JSON only. A browser sends a form to another site without asking, which would allow a forged login.
  app.useBodyParser('json', { limit: '100kb' });
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  app.useGlobalPipes(validationPipe());
  app.useGlobalFilters(new ErrorFilter());
  app.enableShutdownHooks();
  return app;
}
