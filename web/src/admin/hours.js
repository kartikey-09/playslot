import { ApiError } from '../api/client';
import { paiseToRupees, rupeesToPaise } from '../lib/money';
import { slotLength } from '../lib/slotLength';

/** One opening window while it is being edited. The price is the text the admin typed, in rupees. */

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];
export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** `00:00`, `00:30` … `24:00`. Text in this form sorts in time order. */
export const HALF_HOURS = Array.from(
  { length: 49 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
);

let lastKey = 0;
export function newRow(row) {
  return { ...row, key: ++lastKey };
}

export function toRows(hours) {
  return hours.map(({ pricePaise, ...window }) => newRow({ ...window, price: paiseToRupees(pricePaise) }));
}

/** Gives every target day the windows of one day, in place of what it had. */
export function copyDay(rows, from, targets) {
  const days = targets.filter((day) => day !== from);
  const source = rows.filter((row) => row.weekday === from);
  return [
    ...rows.filter((row) => !days.includes(row.weekday)),
    ...days.flatMap((weekday) => source.map((row) => newRow({ ...row, weekday }))),
  ];
}

function minutes(time) {
  return HALF_HOURS.indexOf(time) * 30;
}

/** What is wrong with each window, by its key. The server checks the same rules again. */
export function findProblems(rows, slotMinutes) {
  const problems = new Map();
  for (const row of rows) {
    const length = minutes(row.closes) - minutes(row.opens);
    const overlaps = rows.some(
      (other) =>
        other.key < row.key && other.weekday === row.weekday && other.opens < row.closes && row.opens < other.closes,
    );
    if (length <= 0) problems.set(row.key, 'The closing time must be after the opening time.');
    else if (length < slotMinutes) problems.set(row.key, `Too short for one ${slotLength(slotMinutes)} slot.`);
    else if (overlaps) problems.set(row.key, 'These hours overlap another time on this day.');
    else if (rupeesToPaise(row.price) === null) problems.set(row.key, 'Enter a price in rupees, for example 600.');
  }
  return problems;
}

/** Call it only when `findProblems` found nothing. */
export function toHours(rows) {
  return rows.map(({ weekday, opens, closes, price }) => ({
    weekday,
    opens,
    closes,
    pricePaise: rupeesToPaise(price),
  }));
}

/** The hours of one date in the same editor. They have no weekday, so all rows use this one. */
export const ONE_DAY = 0;

export function dateHoursToRows(hours) {
  return toRows(hours.map((window) => ({ ...window, weekday: ONE_DAY })));
}

export function toDateHours(rows) {
  return toHours(rows).map(({ weekday: _, ...window }) => window);
}

const WINDOW_FIELD = /^hours\.(\d+)/;

/** What the server says is wrong, by window. It counts them (`hours.2.opens`) in the order they were sent. */
export function serverProblems(error, sentKeys) {
  const problems = new Map();
  if (!(error instanceof ApiError)) return problems;
  for (const [field, message] of Object.entries(error.fields)) {
    const key = sentKeys[Number(WINDOW_FIELD.exec(field)?.[1])];
    if (key !== undefined) problems.set(key, message);
  }
  return problems;
}

/** The names of the fields that `serverProblems` shows. */
export function windowFields(error) {
  return error instanceof ApiError ? Object.keys(error.fields).filter((field) => WINDOW_FIELD.test(field)) : [];
}
