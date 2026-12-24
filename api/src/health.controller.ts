import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Db } from './common/db.js';
import { ApiError } from './common/errors.js';

@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(private readonly db: Db) {}

  @Get()
  async check() {
    try {
      await this.db.query('SELECT 1');
    } catch {
      throw new ApiError('INTERNAL', 'The database is not reachable.', undefined, 503);
    }
    return { status: 'ok' };
  }
}
