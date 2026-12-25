import { expect, it } from 'vitest';
import { loginPath, safeNextPath } from './nextPath';

it('keeps a path on this site with its query', () => {
  const venue = '/venues/7?date=2026-12-24&court=1&start=2026-12-24T12:30:00.000Z';
  expect(safeNextPath(venue)).toBe(venue);
});

it('survives the trip through the login address', () => {
  const next = '/venues/7?date=2026-12-24&court=1';
  expect(safeNextPath(new URL(loginPath(next), 'http://x').searchParams.get('next'))).toBe(next);
});

it.each([
  null,
  '',
  'venues',
  'https://evil.example',
  'javascript:alert(1)',
  '//evil.example',
  '/\\evil.example',
  '/\t/evil.example',
  '/\n/evil.example',
  '/.//evil.example',
  '/a/..//evil.example',
])('sends %j to the home page', (next) => {
  expect(safeNextPath(next)).toBe('/');
});

it.each(['/login', '/login?next=/login', '/register'])('does not loop back to %j', (next) => {
  expect(safeNextPath(next)).toBe('/');
});
