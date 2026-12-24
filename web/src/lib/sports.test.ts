import { expect, it } from 'vitest';
import { isSport } from './sports';

it('knows the sports and nothing that every object has', () => {
  expect(isSport('TABLE_TENNIS')).toBe(true);
  for (const value of [null, '', 'tennis', 'toString', 'constructor', '__proto__']) expect(isSport(value)).toBe(false);
});
