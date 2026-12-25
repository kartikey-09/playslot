import { containsPattern, isPgError } from '../common/db.js';
import { ApiError, invalid, notFound } from '../common/errors.js';
import { isInBookingWindow, timeToMinute, WINDOW_TEXT } from '../common/time.js';
import { offsetOf } from '../common/validation.js';
import { toHoursText, weeklyHoursOf } from '../venues/hours.js';

const COURT_COLUMNS = 'id, name, sport, slot_minutes AS "slotMinutes", active';

export async function listAdminVenues(db, query) {
  const pattern = containsPattern(query.q);
  const where = 'v.name ILIKE $1 OR v.area ILIKE $1 OR v.city ILIKE $1';
  const items = await db.query(
    `SELECT v.id, v.name, v.area, v.city, v.active,
            (SELECT count(*)::int FROM courts c WHERE c.venue_id = v.id) AS "courtCount"
     FROM venues v WHERE ${where} ORDER BY lower(v.name), v.id LIMIT $2 OFFSET $3`,
    [pattern, query.pageSize, offsetOf(query)],
  );
  const [count] = await db.query(
    `SELECT count(*)::int AS total FROM venues v WHERE ${where}`,
    [pattern],
  );
  return { items, total: count.total, page: query.page, pageSize: query.pageSize };
}

export async function getAdminVenue(db, id) {
  const [venue] = await db.query(
    `SELECT id, name, description, address, area, city, image_url AS "imageUrl", active FROM venues WHERE id = $1`,
    [id],
  );
  if (!venue) throw notFound('Venue');
  const courts = await db.query(
    `SELECT ${COURT_COLUMNS} FROM courts WHERE venue_id = $1 ORDER BY name`,
    [id],
  );
  const hours = await weeklyHoursOf(db, courts.map((court) => court.id));
  return {
    ...venue,
    courts: courts.map((court) => ({
      ...court,
      hours: hours.filter((h) => h.courtId === court.id).map(toHoursBody),
    })),
  };
}

export async function createVenue(db, body) {
  const [venue] = await db.query(
    `INSERT INTO venues (name, description, address, area, city, image_url, active)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    venueValues(body),
  );
  return getAdminVenue(db, venue.id);
}

export async function updateVenue(db, id, body) {
  await db.query(
    `UPDATE venues SET name = $1, description = $2, address = $3, area = $4, city = $5, image_url = $6, active = $7,
                       updated_at = now() WHERE id = $8`,
    [...venueValues(body), id],
  );
  return getAdminVenue(db, id);
}

export function createCourt(db, venueId, body) {
  checkHours(body);
  return db
    .transaction(async (tx) => {
      const [venue] = await tx.query('SELECT 1 FROM venues WHERE id = $1', [venueId]);
      if (!venue) throw notFound('Venue');
      const [court] = await tx.query(
        `INSERT INTO courts (venue_id, name, sport, slot_minutes, active) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [venueId, body.name, body.sport, body.slotMinutes, body.active],
      );
      await insertHours(tx, court.id, body.hours);
      return readCourt(tx, court.id);
    })
    .catch(throwDuplicateName);
}

export function updateCourt(db, id, body) {
  checkHours(body);
  return db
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

export async function setDateHours(db, courtId, { fromDate, toDate, hours }) {
  const now = new Date();
  if (!isInBookingWindow(fromDate, now)) throw invalid('fromDate', WINDOW_TEXT);
  if (!isInBookingWindow(toDate, now)) throw invalid('toDate', WINDOW_TEXT);
  if (toDate < fromDate) throw invalid('toDate', 'The last date must not be before the first date.');
  await db.transaction(async (tx) => {
    const [court] = await tx.query(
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

const venueValues = (body) => [
  body.name, body.description, body.address, body.area, body.city, body.imageUrl ?? null, body.active,
];

const toHoursBody = (hours) => ({
  weekday: hours.weekday,
  ...toHoursText(hours),
});

const hoursColumns = (hours) => [
  hours.map((h) => timeToMinute(h.opens)),
  hours.map((h) => timeToMinute(h.closes)),
  hours.map((h) => h.pricePaise),
];

/** Windows that touch (18:00 and 18:00) are fine, windows that overlap are not. */
function checkHours({ hours, slotMinutes }) {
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

async function insertHours(tx, courtId, hours) {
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

async function readCourt(tx, id) {
  const [court] = await tx.query(`SELECT ${COURT_COLUMNS} FROM courts WHERE id = $1`, [id]);
  return { ...court, hours: (await weeklyHoursOf(tx, [id])).map(toHoursBody) };
}

function throwDuplicateName(error) {
  if (isPgError(error, '23505', 'courts_venue_id_name_key')) {
    throw new ApiError('DUPLICATE_NAME', 'This venue already has a court with this name.');
  }
  throw error;
}
