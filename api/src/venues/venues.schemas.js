import { z } from 'zod';
import { day, oneOf, optional, pageFields, text } from '../common/validation.js';

export const SPORTS = [
  'BADMINTON', 'FOOTBALL', 'CRICKET', 'TENNIS', 'PICKLEBALL', 'PADEL', 'BASKETBALL', 'TABLE_TENNIS',
];

export const venueQuery = z.object({
  ...pageFields,
  q: optional(text(0, 100), ''),
  sport: optional(oneOf(SPORTS, 'Unknown sport.')),
  city: optional(text(0, 80), ''),
});

export const dayQuery = z.object({ date: day() });
