import { Injectable } from '@nestjs/common';
import { containsPattern, Db } from '../common/db.js';
import { invalid, notFound } from '../common/errors.js';
import { addDays, isInBookingWindow, startOfDay, WINDOW_TEXT } from '../common/time.js';
import { offsetOf, type Page } from '../common/validation.js';
import { type DayHours, hoursInForce } from './hours.js';
import { type Reservation, type Slot, slotsOfDay } from './slots.js';
import type { Sport, VenueQuery } from './venues.dto.js';

export type Court = { id: string; name: string; sport: Sport; slotMinutes: number };
export type CourtDay = Court & { slots: Slot[]; hours: DayHours[]; hasDateHours: boolean };

type VenueCard = {
  id: string;
  name: string;
  area: string;
  city: string;
  imageUrl: string | null;
  sports: Sport[];
  fromPricePaise: number | null;
  courtCount: number;
};

type Venue = {
  id: string;
  name: string;
  description: string;
  address: string;
  area: string;
  city: string;
  imageUrl: string | null;
};

const ACTIVE_COURTS = `
  SELECT id, name, sport, slot_minutes AS "slotMinutes" FROM courts WHERE venue_id = $1 AND active ORDER BY name`;

/** More words than this are ignored. */
const MAX_WORDS = 10;

/** $1 one pattern per word, $2 city, $3 sport. A word has no spaces, so it cannot match across two fields. */
const LISTED = `
  v.active
  AND concat_ws(' ', v.name, v.address, v.area, v.city,
                (SELECT string_agg(s.sport, ' ') FROM courts s WHERE s.venue_id = v.id AND s.active)) ILIKE ALL ($1::text[])
  AND ($2 = '' OR lower(v.city) = lower($2))
  AND EXISTS (SELECT 1 FROM courts s WHERE s.venue_id = v.id AND s.active AND ($3::text IS NULL OR s.sport = $3))`;

@Injectable()
export class VenuesService {
  constructor(private readonly db: Db) {}

  async list(query: VenueQuery): Promise<Page<VenueCard>> {
    const words = query.q.split(/[\s,]+/).filter(Boolean).slice(0, MAX_WORDS);
    const filters = [words.map(containsPattern), query.city, query.sport ?? null];
    const items = await this.db.query<VenueCard>(
      `SELECT v.id, v.name, v.area, v.city, v.image_url AS "imageUrl",
              array_agg(DISTINCT c.sport) AS sports, 
              min(h.price) FILTER (WHERE $3::text IS NULL OR c.sport = $3) AS "fromPricePaise", count(*)::int AS "courtCount"
       FROM venues v
       JOIN courts c ON c.venue_id = v.id AND c.active
       LEFT JOIN LATERAL (SELECT min(price_paise) AS price FROM court_hours WHERE court_id = c.id) h ON true
       WHERE ${LISTED}
       GROUP BY v.id ORDER BY lower(v.name), v.id LIMIT $4 OFFSET $5`,
      [...filters, query.pageSize, offsetOf(query)],
    );
    const [count] = await this.db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM venues v WHERE ${LISTED}`,
      filters,
    );
    return { items, total: count!.total, page: query.page, pageSize: query.pageSize };
  }

  async filters(): Promise<{ sports: Sport[]; cities: string[] }> {
    const [row] = await this.db.query<{ sports: Sport[]; cities: string[] }>(
      `SELECT coalesce(array_agg(DISTINCT c.sport), '{}') AS sports, coalesce(array_agg(DISTINCT v.city), '{}') AS cities
       FROM venues v JOIN courts c ON c.venue_id = v.id AND c.active WHERE v.active`,
    );
    return row!;
  }

  async get(id: string): Promise<Venue & { courts: Court[] }> {
    const [venue] = await this.db.query<Venue>(
      `SELECT id, name, description, address, area, city, image_url AS "imageUrl" FROM venues WHERE id = $1 AND active`,
      [id],
    );
    if (!venue) throw notFound('Venue');
    return { ...venue, courts: await this.db.query<Court>(ACTIVE_COURTS, [id]) };
  }

  /** The day of every active court. Slots carry their reservation, which only an admin may see. */
  async day(venueId: string, date: string, includeInactiveVenue: boolean): Promise<CourtDay[]> {
    const now = new Date();
    if (!isInBookingWindow(date, now)) throw invalid('date', WINDOW_TEXT);
    const [venue] = await this.db.query('SELECT 1 FROM venues WHERE id = $1 AND (active OR $2)', [
      venueId,
      includeInactiveVenue,
    ]);
    if (!venue) throw notFound('Venue');

    const courts = await this.db.query<Court>(ACTIVE_COURTS, [venueId]);
    const courtIds = courts.map((court) => court.id);
    const hours = await hoursInForce(this.db, courtIds, date);
    const reservations = await this.db.query<Reservation & { courtId: string }>(
      `SELECT court_id AS "courtId", id, kind, start_at AS "startAt", end_at AS "endAt", code,
              contact_name AS "contactName", contact_phone AS "contactPhone", block_reason AS reason
       FROM reservations
       WHERE court_id = ANY($1) AND status = 'CONFIRMED' AND tstzrange(start_at, end_at) && tstzrange($2, $3)
       ORDER BY start_at`,
      [courtIds, startOfDay(date), startOfDay(addDays(date, 1))],
    );
    return courts.map((court) => {
      const courtHours = hours.filter((h) => h.courtId === court.id);
      return {
        ...court,
        hours: courtHours,
        hasDateHours: courtHours.some((h) => h.isDateHours),
        slots: slotsOfDay({
          date,
          slotMinutes: court.slotMinutes,
          hours: courtHours,
          reservations: reservations.filter((r) => r.courtId === court.id).map(({ courtId: _, ...rest }) => rest),
          now,
        }),
      };
    });
  }
}
