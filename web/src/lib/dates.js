/**
 * Every date and time in the app means India time, whatever the browser's zone.
 * A calendar date is a `YYYY-MM-DD` string. Arithmetic on it runs in UTC, where no day has 23 or 25 hours.
 */
const INDIA = 'Asia/Kolkata';

export const BOOKING_DAYS = 90;

const indiaDateParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: INDIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const indiaTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: INDIA,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
/*
 * Names and am/pm are written here and not left to Intl. Its texts change between versions ("Sep" or "Sept", other
 * spaces), and the page made on the server must match the one made in the browser letter by letter.
 */
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];

function toUtcDay(date) {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** The India calendar date of an instant. */
export function indiaDate(instant) {
  const parts = indiaDateParts.formatToParts(new Date(instant));
  const part = (type) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function addDays(date, days) {
  const day = toUtcDay(date);
  day.setUTCDate(day.getUTCDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${day.getUTCFullYear()}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}`;
}

/** The dates that can be booked: today in India and the 89 after it. */
export function bookingDates(now = new Date()) {
  return bookingDatesFrom(indiaDate(now));
}

export function bookingDatesFrom(today) {
  return Array.from({ length: BOOKING_DAYS }, (_, i) => addDays(today, i));
}

/** The chosen date when it can be booked, otherwise today. */
export function chosenDate(date, dates) {
  return dates.includes(date) ? date : dates[0];
}

export function dateParts(date) {
  const day = toUtcDay(date);
  return {
    weekday: WEEKDAYS[day.getUTCDay()].slice(0, 3),
    day: String(day.getUTCDate()),
    month: SHORT_MONTHS[day.getUTCMonth()],
  };
}

/** `Thursday, 24 December 2026` */
export function formatLongDate(date) {
  const day = toUtcDay(date);
  return `${WEEKDAYS[day.getUTCDay()]}, ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()}`;
}

/** `6:00 pm` */
export function formatTime(instant) {
  return formatTimeOfDay(indiaTime.format(new Date(instant)));
}

export function formatTimeRange(startAt, endAt) {
  return `${formatTime(startAt)} to ${formatTime(endAt)}`;
}

export const PARTS_OF_DAY = ['Morning', 'Afternoon', 'Evening'];

export function partOfDay(instant) {
  const hour = Number(indiaTime.format(new Date(instant)).slice(0, 2));
  if (hour < 12) return 'Morning';
  return hour < 17 ? 'Afternoon' : 'Evening';
}

/** `06:00` as `6:00 am`. The API writes the end of the day as `24:00`. */
export function formatTimeOfDay(time) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours % 24 < 12 ? 'am' : 'pm'}`;
}
