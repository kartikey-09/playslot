import { expect, it } from 'vitest';
import { toRanges } from './slotRanges';

const hour = (h) => new Date(Date.UTC(2026, 11, 24, h)).toISOString();
const slot = (h) => ({ startAt: hour(h), endAt: hour(h + 1), pricePaise: 60000, status: 'AVAILABLE' });

it('joins neighbours and leaves the gap of a booked slot open', () => {
  expect(toRanges([slot(9), slot(4), slot(5), slot(8)])).toEqual([
    { startAt: hour(4), endAt: hour(6) },
    { startAt: hour(8), endAt: hour(10) },
  ]);
});
