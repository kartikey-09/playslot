import { Controller, Get, Param, Query } from '@nestjs/common';
import { idParam } from '../common/validation.js';
import { DayQuery, VenueQuery } from './venues.dto.js';
import { VenuesService } from './venues.service.js';

@Controller('venues')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get()
  list(@Query() query: VenueQuery) {
    return this.venues.list(query);
  }

  @Get('filters')
  filters() {
    return this.venues.filters();
  }

  @Get(':id')
  get(@Param('id', idParam('Venue')) id: string) {
    return this.venues.get(id);
  }

  @Get(':id/availability')
  async availability(@Param('id', idParam('Venue')) id: string, @Query() { date }: DayQuery) {
    const courts = await this.venues.day(id, date, false);
    return {
      date,
      courts: courts.map(({ hours: _hours, hasDateHours: _hasDateHours, ...court }) => ({
        ...court,
        slots: court.slots.map(({ reservation: _, ...slot }) => slot),
      })),
    };
  }
}
