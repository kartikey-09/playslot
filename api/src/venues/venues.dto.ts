import { IsIn, IsOptional } from 'class-validator';
import { IsDay, PageQuery, Text } from '../common/validation.js';

export const SPORTS = [
  'BADMINTON', 'FOOTBALL', 'CRICKET', 'TENNIS', 'PICKLEBALL', 'PADEL', 'BASKETBALL', 'TABLE_TENNIS',
] as const;
export type Sport = (typeof SPORTS)[number];

export class VenueQuery extends PageQuery {
  @IsOptional() @Text(0, 100)
  q: string = '';

  @IsOptional() @IsIn(SPORTS, { message: 'Unknown sport.' })
  sport?: Sport;

  @IsOptional() @Text(0, 80)
  city: string = '';
}

export class DayQuery {
  @IsDay()
  date: string;
}
