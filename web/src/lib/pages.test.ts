import { expect, it } from 'vitest';
import { lastPage, parsePage } from './pages';

it.each([null, '', '0', '-1', '1.5', 'abc', 'Infinity', 'NaN'])('reads %j as the first page', (text) => {
  expect(parsePage(text)).toBe(1);
});

it('keeps a real page and limits an absurd one to a number the API accepts', () => {
  expect(parsePage('7')).toBe(7);
  expect(parsePage('99999999999999999999')).toBe(1000);
});

it('has a first page even when the list is empty', () => {
  expect(lastPage(0, 12)).toBe(1);
  expect(lastPage(12, 12)).toBe(1);
  expect(lastPage(13, 12)).toBe(2);
});
