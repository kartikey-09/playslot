import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import type { User } from '../auth/auth.service.js';
import { AdminGuard, CurrentUser } from '../auth/guards.js';
import { AdminBookingsQuery } from '../bookings/bookings.dto.js';
import { BookingsService } from '../bookings/bookings.service.js';
import { idParam } from '../common/validation.js';
import { DayQuery } from '../venues/venues.dto.js';
import { toHoursText } from '../venues/hours.js';
import { VenuesService } from '../venues/venues.service.js';
import { AdminVenuesQuery, BlockBody, CourtBody, DateHoursRangeBody, VenueBody } from './admin.dto.js';
import { AdminVenuesService } from './admin-venues.service.js';
import { BlocksService } from './blocks.service.js';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly adminVenues: AdminVenuesService,
    private readonly venues: VenuesService,
    private readonly blocks: BlocksService,
    private readonly bookings: BookingsService,
  ) {}

  @Get('venues')
  listVenues(@Query() query: AdminVenuesQuery) {
    return this.adminVenues.list(query);
  }

  @Post('venues')
  createVenue(@Body() body: VenueBody) {
    return this.adminVenues.create(body);
  }

  @Get('venues/:id')
  getVenue(@Param('id', idParam('Venue')) id: string) {
    return this.adminVenues.get(id);
  }

  @Put('venues/:id')
  updateVenue(@Param('id', idParam('Venue')) id: string, @Body() body: VenueBody) {
    return this.adminVenues.update(id, body);
  }

  @Post('venues/:id/courts')
  createCourt(@Param('id', idParam('Venue')) id: string, @Body() body: CourtBody) {
    return this.adminVenues.createCourt(id, body);
  }

  @Put('courts/:id')
  updateCourt(@Param('id', idParam('Court')) id: string, @Body() body: CourtBody) {
    return this.adminVenues.updateCourt(id, body);
  }

  @Get('venues/:id/availability')
  async availability(@Param('id', idParam('Venue')) id: string, @Query() { date }: DayQuery) {
    const courts = await this.venues.day(id, date, true);
    return { date, courts: courts.map((court) => ({ ...court, hours: court.hours.map(toHoursText) })) };
  }

  @Put('courts/:id/date-hours')
  @HttpCode(204)
  setDateHours(@Param('id', idParam('Court')) id: string, @Body() body: DateHoursRangeBody) {
    return this.adminVenues.setDateHours(id, body);
  }

  @Post('blocks')
  createBlock(@CurrentUser() user: User, @Body() body: BlockBody) {
    return this.blocks.create(user.id, body);
  }

  @Delete('blocks/:id')
  @HttpCode(204)
  removeBlock(@CurrentUser() user: User, @Param('id', idParam('Block')) id: string) {
    return this.blocks.remove(id, user.id);
  }

  @Get('bookings')
  listBookings(@Query() query: AdminBookingsQuery) {
    return this.bookings.listAll(query);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(200)
  cancelBooking(@CurrentUser() user: User, @Param('id', idParam('Booking')) id: string) {
    return this.bookings.cancelAny(user.id, id);
  }
}
