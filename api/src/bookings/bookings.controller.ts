import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { User } from '../auth/auth.service.js';
import { CurrentUser, SignedInGuard } from '../auth/guards.js';
import { invalid } from '../common/errors.js';
import { idParam } from '../common/validation.js';
import { CreateBookingBody, OwnBookingsQuery } from './bookings.dto.js';
import { BookingsService } from './bookings.service.js';

@Controller('bookings')
@UseGuards(SignedInGuard)
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  create(
    @CurrentUser() user: User,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: CreateBookingBody,
  ) {
    if (!isUUID(key, 'all')) throw invalid('Idempotency-Key', 'Send an Idempotency-Key header with a UUID.');
    return this.bookings.create(user.id, key!, body);
  }

  @Get()
  list(@CurrentUser() user: User, @Query() query: OwnBookingsQuery) {
    return this.bookings.listOwn(user.id, query);
  }

  @Get(':id')
  get(@CurrentUser() user: User, @Param('id', idParam('Booking')) id: string) {
    return this.bookings.getOwn(user.id, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() user: User, @Param('id', idParam('Booking')) id: string) {
    return this.bookings.cancelOwn(user.id, id);
  }
}
