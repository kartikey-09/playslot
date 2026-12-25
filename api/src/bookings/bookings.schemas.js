import { z } from 'zod';
import { day, instant, integer, MAX_INT, oneOf, optional, pageFields, phone, text, uuid } from '../common/validation.js';

export const createBookingBody = z.object({
  courtId: uuid('Unknown court.'),
  startAt: instant(),
  expectedPricePaise: integer('expectedPricePaise', 1, MAX_INT),
  contactName: text(2, 80),
  contactPhone: phone(),
});

const oneOfNamed = (name, values) => oneOf(values, `${name} must be one of the following values: ${values.join(', ')}`);

export const ownBookingsQuery = z.object({
  ...pageFields,
  scope: optional(oneOfNamed('scope', ['upcoming', 'past', 'cancelled']), 'upcoming'),
});

export const adminBookingsQuery = z.object({
  ...pageFields,
  venueId: optional(uuid('Unknown venue.')),
  date: optional(day()),
  status: optional(oneOfNamed('status', ['CONFIRMED', 'CANCELLED'])),
  q: optional(text(0, 254), ''),
});
