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
const timeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: INDIA,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const hourFormat = new Intl.DateTimeFormat('en-GB', { timeZone: INDIA, hour: '2-digit', hourCycle: 'h23' });
const shortDateFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const longDateFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function toUtcDay(date: string): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** The India calendar date of an instant. */
export function indiaDate(instant: Date | string): string {
  const parts = indiaDateParts.formatToParts(new Date(instant));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function addDays(date: string, days: number): string {
  const day = toUtcDay(date);
  day.setUTCDate(day.getUTCDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${day.getUTCFullYear()}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}`;
}

/** The dates that can be booked: today in India and the 89 after it. */
export function bookingDates(now = new Date()): string[] {
  const today = indiaDate(now);
  return Array.from({ length: BOOKING_DAYS }, (_, i) => addDays(today, i));
}

export function dateParts(date: string): { weekday: string; day: string; month: string } {
  const parts = shortDateFormat.formatToParts(toUtcDay(date));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { weekday: part('weekday'), day: part('day'), month: part('month') };
}

/** `Thursday, 24 December 2026` */
export function formatLongDate(date: string): string {
  return longDateFormat.format(toUtcDay(date));
}

/** `6:00 pm` */
export function formatTime(instant: string): string {
  return timeFormat.format(new Date(instant));
}

export function formatTimeRange(startAt: string, endAt: string): string {
  return `${formatTime(startAt)} to ${formatTime(endAt)}`;
}

export const PARTS_OF_DAY = ['Morning', 'Afternoon', 'Evening'] as const;

export function partOfDay(instant: string): (typeof PARTS_OF_DAY)[number] {
  const hour = Number(hourFormat.format(new Date(instant)));
  if (hour < 12) return 'Morning';
  return hour < 17 ? 'Afternoon' : 'Evening';
}

/** `06:00` as `6:00 am`. The API writes the end of the day as `24:00`. */
export function formatTimeOfDay(time: string): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours % 24 < 12 ? 'am' : 'pm'}`;
}
