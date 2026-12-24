import type { Sport } from '../api/types';

export const SPORT_NAMES: Record<Sport, string> = {
  BADMINTON: 'Badminton',
  FOOTBALL: 'Football',
  CRICKET: 'Cricket',
  TENNIS: 'Tennis',
  PICKLEBALL: 'Pickleball',
  PADEL: 'Padel',
  BASKETBALL: 'Basketball',
  TABLE_TENNIS: 'Table tennis',
};

export const ALL_SPORTS = Object.keys(SPORT_NAMES) as Sport[];

export function isSport(value: string | null): value is Sport {
  return value !== null && Object.hasOwn(SPORT_NAMES, value);
}
