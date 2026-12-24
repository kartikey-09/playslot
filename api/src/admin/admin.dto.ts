import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsUrl, IsUUID, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { IsDay, IsInstant, MAX_INT, PageQuery, Text } from '../common/validation.js';
import { SPORTS, type Sport } from '../venues/venues.dto.js';

export class AdminVenuesQuery extends PageQuery {
  @IsOptional() @Text(0, 100)
  q: string = '';
}

export class VenueBody {
  @Text(2, 80)
  name: string;

  @Text(0, 2000)
  description: string;

  @Text(2, 200)
  address: string;

  @Text(2, 80)
  area: string;

  @Text(2, 80)
  city: string;

  @IsOptional()
  @MaxLength(2000, { message: 'Use at most 2000 characters.' })
  @IsUrl({ protocols: ['https'], require_protocol: true }, { message: 'Use an https:// address.' })
  imageUrl?: string | null;

  @IsBoolean()
  active: boolean;
}

export class DateHoursBody {
  @Matches(/^([01]\d|2[0-3]):(00|30)$/, { message: 'Use HH:MM in steps of 30 minutes.' })
  opens: string;

  @Matches(/^(([01]\d|2[0-3]):(00|30)|24:00)$/, { message: 'Use HH:MM in steps of 30 minutes, up to 24:00.' })
  closes: string;

  @IsInt() @Min(1) @Max(MAX_INT)
  pricePaise: number;
}

export class HoursBody extends DateHoursBody {
  @IsInt() @Min(0) @Max(6)
  weekday: number;
}

/** IsObject: ValidateNested alone accepts a list inside the list. */
const ListOf = (type: () => new () => object, max: number): PropertyDecorator => (target, key) =>
  [IsArray(), ArrayMaxSize(max), IsObject({ each: true }), ValidateNested({ each: true }), Type(type)]
    .forEach((decorate) => decorate(target, key as string));

const HALF_HOURS_PER_DAY = 48;

export class CourtBody {
  @Text(1, 80)
  name: string;

  @IsIn(SPORTS, { message: 'Unknown sport.' })
  sport: Sport;

  @IsIn([30, 45, 60, 90, 120, 180], { message: 'Use 30, 45, 60, 90, 120 or 180 minutes.' })
  slotMinutes: number;

  @IsBoolean()
  active: boolean;

  @ListOf(() => HoursBody, 7 * HALF_HOURS_PER_DAY)
  hours: HoursBody[];
}

export class DateHoursRangeBody {
  @IsDay()
  fromDate: string;

  @IsDay()
  toDate: string;

  @ListOf(() => DateHoursBody, HALF_HOURS_PER_DAY)
  hours: DateHoursBody[];
}

export class BlockBody {
  @IsUUID('all', { message: 'Unknown court.' })
  courtId: string;

  @IsInstant()
  startAt: string;

  @IsInstant()
  endAt: string;

  @Text(1, 200)
  reason: string;
}
