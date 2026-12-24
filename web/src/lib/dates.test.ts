import { describe, expect, it } from 'vitest';
import {
  addDays,
  bookingDates,
  dateParts,
  formatLongDate,
  formatTime,
  formatTimeOfDay,
  indiaDate,
  partOfDay,
} from './dates';

describe('India dates, with the machine in another zone', () => {
  it('runs in a zone that is not India', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('America/Los_Angeles');
  });

  it('gives the India date between 00:00 and 05:30, when UTC is still on the day before', () => {
    expect(indiaDate('2026-12-23T18:29:59.000Z')).toBe('2026-12-23');
    expect(indiaDate('2026-12-23T18:30:00.000Z')).toBe('2026-12-24');
    expect(indiaDate('2026-12-23T23:59:00.000Z')).toBe('2026-12-24');
  });

  it('starts the bookable days at today in India', () => {
    const dates = bookingDates(new Date('2026-12-23T20:00:00.000Z'));
    expect(dates).toHaveLength(90);
    expect(dates[0]).toBe('2026-12-24');
    expect(dates[89]).toBe('2027-03-23');
  });

  it('adds days over month, year and leap day ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('shows a calendar date as that same day', () => {
    expect(dateParts('2026-12-24')).toEqual({ weekday: 'Thu', day: '24', month: 'Dec' });
    expect(formatLongDate('2026-12-24')).toContain('24 December 2026');
  });

  it('shows instants in India time', () => {
    expect(formatTime('2026-12-24T12:30:00.000Z')).toMatch(/^6:00\spm$/i);
    expect(formatTime('2026-12-24T18:30:00.000Z')).toMatch(/^12:00\sam$/i);
  });

  it.each([
    ['2026-12-23T18:30:00.000Z', 'Morning'], // 00:00 in India
    ['2026-12-24T06:15:00.000Z', 'Morning'], // 11:45
    ['2026-12-24T06:30:00.000Z', 'Afternoon'], // 12:00
    ['2026-12-24T11:29:00.000Z', 'Afternoon'], // 16:59
    ['2026-12-24T11:30:00.000Z', 'Evening'], // 17:00
  ])('puts %s in the %s', (instant, part) => {
    expect(partOfDay(instant)).toBe(part);
  });

  it('names the edges of the day', () => {
    expect(formatTimeOfDay('00:00')).toBe('12:00 am');
    expect(formatTimeOfDay('12:30')).toBe('12:30 pm');
    expect(formatTimeOfDay('24:00')).toBe('12:00 am');
  });
});
