import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { containsPattern, Db, isPgError, type Queryable } from '../common/db.js';
import { ApiError, invalid, notFound, signInFirst } from '../common/errors.js';
import { addDays, dateInIndia, isInBookingWindow, startOfDay } from '../common/time.js';
import { offsetOf, type Page, type PageQuery } from '../common/validation.js';
import { hoursInForce } from '../venues/hours.js';
import { slotsOfDay } from '../venues/slots.js';
import type { Sport } from '../venues/venues.dto.js';
import type { AdminBookingsQuery, CreateBookingBody, OwnBookingsQuery } from './bookings.dto.js';

export type Booking = {
  id: string;
  code: string;
  status: 'CONFIRMED' | 'CANCELLED';
  startAt: Date;
  endAt: Date;
  pricePaise: number;
  contactName: string;
  contactPhone: string;
  createdAt: Date;
  cancelledAt: Date | null;
  canCancel: boolean;
  court: { id: string; name: string; sport: Sport };
  venue: { id: string; name: string; address: string; area: string; city: string; active: boolean };
};
export type AdminBooking = Booking & { userEmail: string };

const MAX_UPCOMING = 10;

const COLUMNS = `
  r.id, r.code, r.status, r.start_at AS "startAt", r.end_at AS "endAt", r.price_paise AS "pricePaise",
  r.contact_name AS "contactName", r.contact_phone AS "contactPhone", r.created_at AS "createdAt",
  r.cancelled_at AS "cancelledAt", (r.status = 'CONFIRMED' AND r.start_at > now()) AS "canCancel",
  json_build_object('id', c.id, 'name', c.name, 'sport', c.sport) AS court,
  json_build_object('id', v.id, 'name', v.name, 'address', v.address, 'area', v.area, 'city', v.city,
                    'active', v.active) AS venue`;

const FROM = `
  FROM reservations r JOIN courts c ON c.id = r.court_id JOIN venues v ON v.id = c.venue_id`;

const SCOPES = {
  upcoming: { where: `r.status = 'CONFIRMED' AND r.end_at > now()`, order: 'r.start_at, r.id' },
  past: { where: `r.status = 'CONFIRMED' AND r.end_at <= now()`, order: 'r.start_at DESC, r.id' },
  cancelled: { where: `r.status = 'CANCELLED'`, order: 'r.start_at DESC, r.id' },
};

@Injectable()
export class BookingsService {
  constructor(private readonly db: Db) {}

  create(userId: string, idempotencyKey: string, body: CreateBookingBody): Promise<Booking> {
    return this.db
      .transaction(async (tx) => {
        // One booking at a time per player: this makes the limit and the repeated key safe under parallel requests.
        await lockUser(tx, userId);
        const repeated = await findRepeated(tx, userId, idempotencyKey, body);
        if (repeated) return readOwn(tx, userId, repeated);

        const slot = await findBookableSlot(tx, body);
        if (slot.pricePaise !== body.expectedPricePaise) {
          throw new ApiError('PRICE_CHANGED', 'The price of this slot has changed. Check the new price and try again.');
        }
        await checkLimit(tx, userId);

        const [created] = await tx.query<{ id: string }>(
          `INSERT INTO reservations (kind, court_id, start_at, end_at, created_by, code, contact_name, contact_phone,
                                     contact_email, price_paise, idempotency_key)
           VALUES ('BOOKING', $1, $2, $3, $4, $5, $6, $7, (SELECT email FROM users WHERE id = $4), $8, $9) RETURNING id`,
          [body.courtId, slot.startAt, slot.endAt, userId, bookingCode(), body.contactName, body.contactPhone,
            slot.pricePaise, idempotencyKey],
        );
        return readOwn(tx, userId, created!.id);
      })
      .catch(throwSlotTaken);
  }

  getOwn(userId: string, id: string): Promise<Booking> {
    return readOwn(this.db, userId, id);
  }

  cancelOwn(userId: string, id: string): Promise<Booking> {
    return this.db.transaction(async (tx) => {
      const cancelled = await cancel(tx, id, userId, userId);
      const booking = await readOwn(tx, userId, id);
      if (!cancelled) throw notCancellable();
      return booking;
    });
  }

  cancelAny(adminId: string, id: string): Promise<AdminBooking> {
    return this.db.transaction(async (tx) => {
      const cancelled = await cancel(tx, id, adminId, null);
      const booking = await readAny(tx, id);
      if (!cancelled) throw notCancellable();
      return booking;
    });
  }

  listOwn(userId: string, query: OwnBookingsQuery): Promise<Page<Booking>> {
    const { where, order } = SCOPES[query.scope];
    return this.page(COLUMNS, `r.created_by = $1 AND ${where}`, [userId], order, query);
  }

  listAll(query: AdminBookingsQuery): Promise<Page<AdminBooking>> {
    const from = query.date ? startOfDay(query.date) : null;
    const to = query.date ? startOfDay(addDays(query.date, 1)) : null;
    return this.page(
      `${COLUMNS}, r.contact_email AS "userEmail"`,
      `($1::uuid IS NULL OR v.id = $1)
       AND ($2::timestamptz IS NULL OR (r.start_at >= $2 AND r.start_at < $3::timestamptz))
       AND ($4::text IS NULL OR r.status = $4)
       AND (r.code ILIKE $5 OR r.contact_name ILIKE $5 OR r.contact_phone ILIKE $6 OR r.contact_email ILIKE $5)`,
      [query.venueId ?? null, from, to, query.status ?? null, containsPattern(query.q),
        containsPattern(phoneSearchText(query.q))],
      'r.start_at DESC, r.id',
      query,
    );
  }

  private async page<T extends Booking>(
    columns: string, where: string, values: unknown[], order: string, query: PageQuery,
  ): Promise<Page<T>> {
    const source = `${FROM} WHERE r.kind = 'BOOKING' AND ${where}`;
    const limits = `LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    const items = await this.db.query<T>(`SELECT ${columns} ${source} ORDER BY ${order} ${limits}`, [
      ...values, query.pageSize, offsetOf(query),
    ]);
    const [count] = await this.db.query<{ total: number }>(`SELECT count(*)::int AS total ${source}`, values);
    return { items, total: count!.total, page: query.page, pageSize: query.pageSize };
  }
}

/**
 * Every change to a player's bookings starts here, before any other lock. A sign-in that moves a guest's bookings locks
 * the same row, so it runs completely before or completely after.
 */
async function lockUser(tx: Queryable, userId: string) {
  const [user] = await tx.query('SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE', [userId]);
  // A guest who signed in while this request was waiting.
  if (!user) throw signInFirst();
}

async function readOwn(db: Queryable, userId: string, id: string): Promise<Booking> {
  const [booking] = await db.query<Booking>(
    `SELECT ${COLUMNS} ${FROM} WHERE r.kind = 'BOOKING' AND r.id = $1 AND r.created_by = $2`,
    [id, userId],
  );
  if (!booking) throw notFound('Booking');
  return booking;
}

async function readAny(db: Queryable, id: string): Promise<AdminBooking> {
  const [booking] = await db.query<AdminBooking>(
    `SELECT ${COLUMNS}, r.contact_email AS "userEmail" ${FROM} WHERE r.kind = 'BOOKING' AND r.id = $1`,
    [id],
  );
  if (!booking) throw notFound('Booking');
  return booking;
}

/** `ownerId` limits the cancel to that player's bookings. An admin passes null. Returns whether it was cancelled. */
async function cancel(tx: Queryable, id: string, cancelledBy: string, ownerId: string | null): Promise<boolean> {
  await lockUser(tx, cancelledBy);
  // now() is the start of the transaction, which may be long ago after waiting for the lock.
  const cancelled = await tx.query(
    `UPDATE reservations SET status = 'CANCELLED', cancelled_at = now(), cancelled_by = $2
     WHERE id = $1 AND kind = 'BOOKING' AND ($3::uuid IS NULL OR created_by = $3)
       AND status = 'CONFIRMED' AND start_at > clock_timestamp()
     RETURNING id`,
    [id, cancelledBy, ownerId],
  );
  return cancelled.length > 0;
}

const notCancellable = () =>
  new ApiError('NOT_CANCELLABLE', 'This booking has already started or is already cancelled.');

async function findRepeated(tx: Queryable, userId: string, key: string, body: CreateBookingBody) {
  const [previous] = await tx.query<{ id: string; courtId: string; startAt: Date }>(
    `SELECT id, court_id AS "courtId", start_at AS "startAt" FROM reservations
     WHERE created_by = $1 AND idempotency_key = $2`,
    [userId, key],
  );
  if (!previous) return null;
  if (previous.courtId !== body.courtId.toLowerCase() || previous.startAt.getTime() !== Date.parse(body.startAt)) {
    throw invalid('Idempotency-Key', 'This key was already used for a different slot.');
  }
  return previous.id;
}

async function findBookableSlot(tx: Queryable, body: CreateBookingBody) {
  const [court] = await tx.query<{ slotMinutes: number; active: boolean }>(
    `SELECT c.slot_minutes AS "slotMinutes", (c.active AND v.active) AS active
     FROM courts c JOIN venues v ON v.id = c.venue_id
     WHERE c.id = $1 FOR NO KEY UPDATE OF c FOR SHARE OF v`,
    [body.courtId],
  );
  if (!court?.active) throw notFound('Court');

  const now = new Date();
  const startAt = new Date(body.startAt);
  const date = dateInIndia(startAt);
  if (!isInBookingWindow(date, now)) throw invalidSlot();
  // Read after the lock, so an hours edit that finished while waiting is seen.
  const hours = await hoursInForce(tx, [body.courtId], date);
  // Reservations are left out on purpose: the exclusion constraint decides whether the slot is free.
  const slot = slotsOfDay({ date, slotMinutes: court.slotMinutes, hours, reservations: [], now }).find(
    (candidate) => candidate.startAt.getTime() === startAt.getTime(),
  );
  if (!slot || slot.status === 'PAST') throw invalidSlot();
  return slot;
}

const invalidSlot = () => new ApiError('INVALID_SLOT', 'This slot cannot be booked. Choose another one.');

async function checkLimit(tx: Queryable, userId: string) {
  const [upcoming] = await tx.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM reservations
     WHERE created_by = $1 AND kind = 'BOOKING' AND status = 'CONFIRMED' AND end_at > now()`,
    [userId],
  );
  if (upcoming!.total >= MAX_UPCOMING) {
    throw new ApiError('BOOKING_LIMIT', `You can have at most ${MAX_UPCOMING} upcoming bookings. Cancel one first.`);
  }
}

/** Phones are stored as `+91XXXXXXXXXX`. People type spaces, dashes and a leading 0. */
function phoneSearchText(q: string): string {
  // Text without digits, such as "-", must not become an empty search that finds everything.
  return q.replace(/[\s-]/g, '').replace(/^(\+91|0)(?=[6-9])/, '') || q;
}

export function throwSlotTaken(error: unknown): never {
  if (isPgError(error, '23P01', 'reservations_no_overlap')) {
    throw new ApiError('SLOT_TAKEN', 'This time was just taken. Choose another slot.');
  }
  throw error;
}

/** No 0/O or 1/I, because people read codes aloud. */
const CODE_LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export const bookingCode = () =>
  `PS-${Array.from({ length: 8 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('')}`;
