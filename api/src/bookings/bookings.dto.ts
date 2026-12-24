import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { IsDay, IsInstant, MAX_INT, PageQuery, Phone, Text } from '../common/validation.js';

export class CreateBookingBody {
  @IsUUID('all', { message: 'Unknown court.' })
  courtId: string;

  @IsInstant()
  startAt: string;

  @IsInt() @Min(1) @Max(MAX_INT)
  expectedPricePaise: number;

  @Text(2, 80)
  contactName: string;

  @Phone()
  contactPhone: string;
}

export class OwnBookingsQuery extends PageQuery {
  @IsOptional() @IsIn(['upcoming', 'past', 'cancelled'])
  scope: 'upcoming' | 'past' | 'cancelled' = 'upcoming';
}

export class AdminBookingsQuery extends PageQuery {
  @IsOptional() @IsUUID('all', { message: 'Unknown venue.' })
  venueId?: string;

  @IsOptional() @IsDay()
  date?: string;

  @IsOptional() @IsIn(['CONFIRMED', 'CANCELLED'])
  status?: 'CONFIRMED' | 'CANCELLED';

  @IsOptional() @Text(0, 254)
  q: string = '';
}
