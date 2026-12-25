export const SPORT_NAMES = {
  BADMINTON: 'Badminton',
  FOOTBALL: 'Football',
  CRICKET: 'Cricket',
  TENNIS: 'Tennis',
  PICKLEBALL: 'Pickleball',
  PADEL: 'Padel',
  BASKETBALL: 'Basketball',
  TABLE_TENNIS: 'Table tennis',
};

export const ALL_SPORTS = Object.keys(SPORT_NAMES);

export function isSport(value) {
  return value !== null && Object.hasOwn(SPORT_NAMES, value);
}
