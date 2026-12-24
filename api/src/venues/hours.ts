import type { Queryable } from '../common/db.js';
import { minuteToTime, weekdayOf } from '../common/time.js';

export type DayHours = { opensMin: number; closesMin: number; pricePaise: number };

const COLUMNS = 'court_id AS "courtId", opens_min AS "opensMin", closes_min AS "closesMin", price_paise AS "pricePaise"';

/** The only answer to "which hours count on this date": the hours of the date if there are any, otherwise the weekly ones. */
export function hoursInForce(
  db: Queryable,
  courtIds: string[],
  date: string,
): Promise<(DayHours & { courtId: string; isDateHours: boolean })[]> {
  return db.query(
    `SELECT ${COLUMNS}, true AS "isDateHours" FROM court_date_hours WHERE court_id = ANY($1) AND date = $2::date
     UNION ALL
     SELECT ${COLUMNS}, false FROM court_hours w
     WHERE court_id = ANY($1) AND weekday = $3
       AND NOT EXISTS (SELECT 1 FROM court_date_hours d WHERE d.court_id = w.court_id AND d.date = $2::date)
     ORDER BY "opensMin"`,
    [courtIds, date, weekdayOf(date)],
  );
}

export function weeklyHoursOf(
  db: Queryable,
  courtIds: string[],
): Promise<(DayHours & { courtId: string; weekday: number })[]> {
  return db.query(
    `SELECT ${COLUMNS}, weekday FROM court_hours WHERE court_id = ANY($1) ORDER BY weekday, opens_min`,
    [courtIds],
  );
}

export const toHoursText = ({ opensMin, closesMin, pricePaise }: DayHours) => ({
  opens: minuteToTime(opensMin),
  closes: minuteToTime(closesMin),
  pricePaise,
});
