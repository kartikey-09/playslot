import { Injectable } from '@nestjs/common';
import { throwSlotTaken } from '../bookings/bookings.service.js';
import { Db } from '../common/db.js';
import { invalid, notFound } from '../common/errors.js';
import { dateInIndia, isInBookingWindow, MINUTE_MS, WINDOW_TEXT } from '../common/time.js';
import type { BlockBody } from './admin.dto.js';

type Block = { id: string; courtId: string; startAt: Date; endAt: Date; reason: string };

@Injectable()
export class BlocksService {
  constructor(private readonly db: Db) {}

  create(adminId: string, body: BlockBody): Promise<Block> {
    const startAt = new Date(body.startAt);
    const endAt = new Date(body.endAt);
    checkTimes(startAt, endAt, new Date());
    return this.db
      .transaction(async (tx) => {
        // Same lock as a booking. Without it the constraint and the foreign key could wait on each other.
        const [court] = await tx.query('SELECT 1 FROM courts WHERE id = $1 FOR NO KEY UPDATE', [body.courtId]);
        if (!court) throw notFound('Court');
        const [block] = await tx.query<Block>(
          `INSERT INTO reservations (kind, court_id, start_at, end_at, created_by, block_reason)
           VALUES ('BLOCK', $1, $2, $3, $4, $5)
           RETURNING id, court_id AS "courtId", start_at AS "startAt", end_at AS "endAt", block_reason AS reason`,
          [body.courtId, startAt, endAt, adminId, body.reason],
        );
        return block!;
      })
      .catch(throwSlotTaken);
  }

  async remove(id: string, adminId: string): Promise<void> {
    const [removed] = await this.db.query(
      `UPDATE reservations SET status = 'CANCELLED', cancelled_at = now(), cancelled_by = $2
       WHERE id = $1 AND kind = 'BLOCK' AND status = 'CONFIRMED' RETURNING id`,
      [id, adminId],
    );
    if (!removed) throw notFound('Block');
  }
}

/** The start may be in the past, so that a running slot can be blocked. */
function checkTimes(startAt: Date, endAt: Date, now: Date) {
  // 45-minute slots start on quarter hours.
  const quarterHour = 15 * MINUTE_MS;
  if (startAt.getTime() % quarterHour !== 0) throw invalid('startAt', 'Use whole quarter hours.');
  if (endAt.getTime() % quarterHour !== 0) throw invalid('endAt', 'Use whole quarter hours.');
  if (endAt <= startAt) throw invalid('endAt', 'The end must be after the start.');
  if (endAt <= now) throw invalid('endAt', 'The end must be in the future.');
  // 24:00 belongs to the day that ends, so the last moment is compared.
  if (dateInIndia(startAt) !== dateInIndia(new Date(endAt.getTime() - 1))) {
    throw invalid('endAt', 'A block must start and end on the same day.');
  }
  if (!isInBookingWindow(dateInIndia(startAt), now)) throw invalid('startAt', WINDOW_TEXT);
}
