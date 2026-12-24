import { Injectable } from '@nestjs/common';
import { containsPattern, Db, isPgError, type Queryable } from '../common/db.js';
import { ApiError, invalid, notFound } from '../common/errors.js';
import { isInBookingWindow, timeToMinute, WINDOW_TEXT } from '../common/time.js';
import { offsetOf, type Page } from '../common/validation.js';
import { type DayHours, toHoursText, weeklyHoursOf } from '../venues/hours.js';
import type { Court } from '../venues/venues.service.js';
import type { AdminVenuesQuery, CourtBody, DateHoursBody, DateHoursRangeBody, HoursBody, VenueBody } from './admin.dto.js';

type AdminCourt = Court & { active: boolean; hours: HoursBody[] };
type AdminVenue = VenueBody & { id: string; courts: AdminCourt[] };
type AdminVenueRow = { id: string; name: string; area: string; city: string; active: boolean; courtCount: number };

const COURT_COLUMNS = 'id, name, sport, slot_minutes AS "slotMinutes", active';

@Injectable()
export class AdminVenuesService {
  constructor(private readonly db: Db) {}

  async list(query: AdminVenuesQuery): Promise<Page<AdminVenueRow>> {
    const pattern = containsPattern(query.q);
    const where = 'v.name ILIKE $1 OR v.area ILIKE $1 OR v.city ILIKE $1';
    const items = await this.db.query<AdminVenueRow>(
      `SELECT v.id, v.name, v.area, v.city, v.active,
              (SELECT count(*)::int FROM courts c WHERE c.venue_id = v.id) AS "courtCount"
       FROM venues v WHERE ${where} ORDER BY lower(v.name), v.id LIMIT $2 OFFSET $3`,
      [pattern, query.pageSize, offsetOf(query)],
    );
    const [count] = await this.db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM venues v WHERE ${where}`,
      [pattern],
    );
    return { items, total: count!.total, page: query.page, pageSize: query.pageSize };
  }

  async get(id: string): Promise<AdminVenue> {
    const [venue] = await this.db.query<Omit<AdminVenue, 'courts'>>(
      `SELECT id, name, description, address, area, city, image_url AS "imageUrl", active FROM venues WHERE id = $1`,
      [id],
    );
    if (!venue) throw notFound('Venue');
    const courts = await this.db.query<Omit<AdminCourt, 'hours'>>(
      `SELECT ${COURT_COLUMNS} FROM courts WHERE venue_id = $1 ORDER BY name`,
      [id],
    );
    const hours = await weeklyHoursOf(this.db, courts.map((court) => court.id));
    return {
      ...venue,
      courts: courts.map((court) => ({
        ...court,
        hours: hours.filter((h) => h.courtId === court.id).map(toHoursBody),
      })),
    };
  }

  async create(body: VenueBody): Promise<AdminVenue> {
    const [venue] = await this.db.query<{ id: string }>(
      `INSERT INTO venues (name, description, address, area, city, image_url, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      venueValues(body),
    );
    return this.get(venue!.id);
  }

  async update(id: string, body: VenueBody): Promise<AdminVenue> {
    await this.db.query(
      `UPDATE venues SET name = $1, description = $2, address = $3, area = $4, city = $5, image_url = $6, active = $7,
                         updated_at = now() WHERE id = $8`,
      [...venueValues(body), id],
    );
    return this.get(id);
  }

  createCourt(venueId: string, body: CourtBody): Promise<AdminCourt> {
    checkHours(body);
    return this.db
      .transaction(async (tx) => {
        const [venue] = await tx.query('SELECT 1 FROM venues WHERE id = $1', [venueId]);
        if (!venue) throw notFound('Venue');
        const [court] = await tx.query<{ id: string }>(
          `INSERT INTO courts (venue_id, name, sport, slot_minutes, active) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [venueId, body.name, body.sport, body.slotMinutes, body.active],
        );
        await insertHours(tx, court!.id, body.hours);
        return readCourt(tx, court!.id);
      })
      .catch(throwDuplicateName);
  }

  updateCourt(id: string, body: CourtBody): Promise<AdminCourt> {
    checkHours(body);
    return this.db
      .transaction(async (tx) => {
        const [court] = await tx.query('SELECT 1 FROM courts WHERE id = $1 FOR NO KEY UPDATE', [id]);
        if (!court) throw notFound('Court');
        await tx.query('UPDATE courts SET name = $1, sport = $2, slot_minutes = $3, active = $4 WHERE id = $5', [
          body.name, body.sport, body.slotMinutes, body.active, id,
        ]);
        await tx.query('DELETE FROM court_hours WHERE court_id = $1', [id]);
        await insertHours(tx, id, body.hours);
        return readCourt(tx, id);
      })
      .catch(throwDuplicateName);
  }

  async setDateHours(courtId: string, { fromDate, toDate, hours }: DateHoursRangeBody): Promise<void> {
    const now = new Date();
    if (!isInBookingWindow(fromDate, now)) throw invalid('fromDate', WINDOW_TEXT);
    if (!isInBookingWindow(toDate, now)) throw invalid('toDate', WINDOW_TEXT);
    if (toDate < fromDate) throw invalid('toDate', 'The last date must not be before the first date.');
    await this.db.transaction(async (tx) => {
      const [court] = await tx.query<{ slotMinutes: number }>(
        'SELECT slot_minutes AS "slotMinutes" FROM courts WHERE id = $1 FOR NO KEY UPDATE',
        [courtId],
      );
      if (!court) throw notFound('Court');
      checkHours({ hours, slotMinutes: court.slotMinutes });
      await tx.query('DELETE FROM court_date_hours WHERE court_id = $1 AND date BETWEEN $2::date AND $3::date', [
        courtId, fromDate, toDate,
      ]);
      await tx.query(
        `INSERT INTO court_date_hours (court_id, date, opens_min, closes_min, price_paise)
         SELECT $1::uuid, day::date, h.*
         FROM generate_series($2::date, $3::date, '1 day') AS day,
              unnest($4::smallint[], $5::smallint[], $6::integer[]) AS h`,
        [courtId, fromDate, toDate, ...hoursColumns(hours)],
      );
    });
  }
}

const venueValues = (body: VenueBody) => [
  body.name, body.description, body.address, body.area, body.city, body.imageUrl ?? null, body.active,
];

const toHoursBody = (hours: DayHours & { weekday: number }): HoursBody => ({
  weekday: hours.weekday,
  ...toHoursText(hours),
});

const hoursColumns = (hours: DateHoursBody[]) => [
  hours.map((h) => timeToMinute(h.opens)),
  hours.map((h) => timeToMinute(h.closes)),
  hours.map((h) => h.pricePaise),
];

/** Windows that touch (18:00 and 18:00) are fine, windows that overlap are not. */
function checkHours({ hours, slotMinutes }: { hours: (DateHoursBody & { weekday?: number })[]; slotMinutes: number }) {
  const windows = hours.map((h) => ({ weekday: h.weekday, from: timeToMinute(h.opens), to: timeToMinute(h.closes) }));
  windows.forEach((window, index) => {
    if (window.to - window.from < slotMinutes) {
      throw invalid(`hours.${index}`, `Opening hours must fit at least one slot of ${slotMinutes} minutes.`);
    }
    const overlaps = windows.some(
      (other, i) => i < index && other.weekday === window.weekday && other.from < window.to && window.from < other.to,
    );
    if (overlaps) throw invalid(`hours.${index}`, 'Opening hours overlap with another window on the same day.');
  });
}

async function insertHours(tx: Queryable, courtId: string, hours: HoursBody[]) {
  await tx.query(
    `INSERT INTO court_hours (court_id, weekday, opens_min, closes_min, price_paise)
     SELECT $1::uuid, * FROM unnest($2::smallint[], $3::smallint[], $4::smallint[], $5::integer[])`,
    [
      courtId,
      hours.map((h) => h.weekday),
      ...hoursColumns(hours),
    ],
  );
}

async function readCourt(tx: Queryable, id: string): Promise<AdminCourt> {
  const [court] = await tx.query<Omit<AdminCourt, 'hours'>>(`SELECT ${COURT_COLUMNS} FROM courts WHERE id = $1`, [id]);
  return { ...court!, hours: (await weeklyHoursOf(tx, [id])).map(toHoursBody) };
}

function throwDuplicateName(error: unknown): never {
  if (isPgError(error, '23505', 'courts_venue_id_name_key')) {
    throw new ApiError('DUPLICATE_NAME', 'This venue already has a court with this name.');
  }
  throw error;
}
