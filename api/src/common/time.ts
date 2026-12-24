/** India has one time zone and no daylight saving, so a fixed offset is exact. */
const INDIA_OFFSET_MS = 330 * 60_000;
export const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Today and the next 89 days. */
const BOOKING_WINDOW_DAYS = 90;
export const WINDOW_TEXT = `Choose a date from today to ${BOOKING_WINDOW_DAYS - 1} days ahead.`;

export const dateInIndia = (instant: Date): string =>
  new Date(instant.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);

export const startOfDay = (date: string): Date => new Date(`${date}T00:00:00+05:30`);

export const atMinute = (date: string, minute: number): Date =>
  new Date(startOfDay(date).getTime() + minute * MINUTE_MS);

export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

export function isRealDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

export function isInBookingWindow(date: string, now: Date): boolean {
  const today = dateInIndia(now);
  return date >= today && date < addDays(today, BOOKING_WINDOW_DAYS);
}

export function minuteToTime(minute: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

export function timeToMinute(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours! * 60 + minutes!;
}
