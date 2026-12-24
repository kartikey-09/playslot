import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { Phone, Text } from '../common/validation.js';

const Email = () => Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));

export class LoginBody {
  @Email() @MaxLength(254, { message: 'Use at most 254 characters.' }) @IsEmail({}, { message: 'Enter an email address.' })
  email: string;

  @IsString({ message: 'Enter your password.' }) @Length(1, 128, { message: 'Enter your password.' })
  password: string;
}

export class GuestBody {
  @Text(2, 80)
  name: string;

  @Email() @MaxLength(254, { message: 'Use at most 254 characters.' }) @IsEmail({}, { message: 'Enter an email address.' })
  email: string;

  @Phone()
  phone: string;
}

export class RegisterBody extends GuestBody {
  @Length(8, 128, { message: 'Use 8 to 128 characters.' })
  password: string;
}
