import { expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { copyDay, dateHoursToRows, findProblems, newRow, serverProblems, toDateHours, toHours, toRows } from './hours';

const window = (weekday: number, opens: string, closes: string, price = '600') =>
  newRow({ weekday, opens, closes, price });

it('replaces the hours of the target days and leaves the other days alone', () => {
  const rows = [
    window(1, '06:00', '17:00'),
    window(1, '17:00', '24:00', '900'),
    window(2, '10:00', '11:00'),
    window(0, '08:00', '12:00'),
  ];
  const hours = toHours(copyDay(rows, 1, [1, 2]));
  expect(hours.filter((h) => h.weekday === 2)).toEqual([
    { weekday: 2, opens: '06:00', closes: '17:00', pricePaise: 60000 },
    { weekday: 2, opens: '17:00', closes: '24:00', pricePaise: 90000 },
  ]);
  expect(hours.filter((h) => h.weekday === 1)).toHaveLength(2);
  expect(hours.filter((h) => h.weekday === 0)).toHaveLength(1);
});

it('accepts windows that touch, up to midnight', () => {
  expect(findProblems([window(1, '06:00', '17:00'), window(1, '17:00', '24:00')], 60).size).toBe(0);
});

it('marks only the later of two windows that overlap on the same day', () => {
  const early = window(1, '06:00', '12:00');
  const late = window(1, '11:30', '14:00');
  const otherDay = window(2, '11:30', '14:00');
  expect([...findProblems([late, otherDay, early], 60).keys()]).toEqual([late.key]);
});

it.each([
  ['10:00', '10:00', '600'],
  ['12:00', '10:00', '600'],
  ['10:00', '11:00', '600'],
  ['10:00', '12:00', ''],
])('refuses %s to %s at %j for 90 minute slots', (opens, closes, price) => {
  expect(findProblems([window(1, opens, closes, price)], 90).size).toBe(1);
});

it('saves the prices it loaded', () => {
  const hours = [{ weekday: 1, opens: '06:00', closes: '24:00', pricePaise: 115055 }];
  expect(toHours(toRows(hours))).toEqual(hours);
});

it('sends the hours of a date without a weekday, which the API refuses', () => {
  const hours = [{ opens: '18:00', closes: '24:00', pricePaise: 120050 }];
  expect(toDateHours(dateHoursToRows(hours))).toEqual(hours);
});

it('puts a server error on the window it was sent as, not on the one now in its place', () => {
  const error = new ApiError(400, 'VALIDATION', 'x', {
    'hours.1.opens': 'Bad time.',
    'hours.7': 'Unknown.',
    name: 'Short.',
  });
  expect([...serverProblems(error, [11, 12])]).toEqual([[12, 'Bad time.']]);
});
