import { describe, expect, it } from 'vitest';
import { formatPaise, paiseToRupees, rupeesToPaise } from './money';

describe('rupeesToPaise', () => {
  it.each([
    ['600', 60000],
    [' 1,200 ', 120000],
    ['1,00,000', 10000000],
    ['4.35', 435],
    ['1.1', 110],
    ['0.29', 29],
    ['1150.55', 115055],
  ])('reads %j', (text, paise) => {
    expect(rupeesToPaise(text)).toBe(paise);
  });

  it.each(['', '0', '0.00', '-5', '1.234', '12abc', '1e3', '.5', '5.', '1,2', '21474836.48', '99999999999999999999'])(
    'refuses %j',
    (text) => {
      expect(rupeesToPaise(text)).toBeNull();
    },
  );

  it('gives back the same paise after a price is loaded into the form', () => {
    for (const paise of [1, 29, 435, 60000, 115055, 2147483647]) {
      expect(rupeesToPaise(paiseToRupees(paise))).toBe(paise);
    }
  });
});

it('shows paise only when there are some', () => {
  expect(formatPaise(120000)).toBe('₹1,200');
  expect(formatPaise(60050)).toBe('₹600.50');
});
