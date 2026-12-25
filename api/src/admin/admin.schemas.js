import { z } from 'zod';
import {
  bool, day, httpsUrl, instant, integer, list, matching, MAX_INT, oneOf, optional, pageFields, text, uuid,
} from '../common/validation.js';
import { SPORTS } from '../venues/venues.schemas.js';

const HALF_HOURS_PER_DAY = 48;

export const adminVenuesQuery = z.object({ ...pageFields, q: optional(text(0, 100), '') });

export const venueBody = z.object({
  name: text(2, 80),
  description: text(0, 2000),
  address: text(2, 200),
  area: text(2, 80),
  city: text(2, 80),
  imageUrl: optional(httpsUrl(), null),
  active: bool('active'),
});

const dateHours = z.object({
  opens: matching(/^([01]\d|2[0-3]):(00|30)$/, 'Use HH:MM in steps of 30 minutes.'),
  closes: matching(/^(([01]\d|2[0-3]):(00|30)|24:00)$/, 'Use HH:MM in steps of 30 minutes, up to 24:00.'),
  pricePaise: integer('pricePaise', 1, MAX_INT),
});

const weeklyHours = z.object({ weekday: integer('weekday', 0, 6), ...dateHours.shape });

export const courtBody = z.object({
  name: text(1, 80),
  sport: oneOf(SPORTS, 'Unknown sport.'),
  slotMinutes: oneOf([30, 45, 60, 90, 120, 180], 'Use 30, 45, 60, 90, 120 or 180 minutes.'),
  active: bool('active'),
  hours: list('hours', weeklyHours, 7 * HALF_HOURS_PER_DAY),
});

export const dateHoursRangeBody = z.object({
  fromDate: day(),
  toDate: day(),
  hours: list('hours', dateHours, HALF_HOURS_PER_DAY),
});

export const blockBody = z.object({
  courtId: uuid('Unknown court.'),
  startAt: instant(),
  endAt: instant(),
  reason: text(1, 200),
});
