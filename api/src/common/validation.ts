import { ParseUUIDPipe, ValidationPipe } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, Length, Max, Min, ValidateBy, type ValidationError } from 'class-validator';
import { ApiError, notFound } from './errors.js';
import { isRealDate } from './time.js';

/** Largest value of a Postgres integer. */
export const MAX_INT = 2_147_483_647;

export const validationPipe = () =>
  new ValidationPipe({
    transform: true,
    whitelist: true,
    exceptionFactory: (errors) =>
      new ApiError('VALIDATION', 'Check the highlighted fields.', Object.fromEntries(errors.flatMap((e) => flatten(e)))),
  });

/** Nested fields are joined with dots: `hours.0.opens`. */
function flatten(error: ValidationError, parent = ''): [string, string][] {
  const path = parent + error.property;
  const own = Object.values(error.constraints ?? {})[0];
  const nested = (error.children ?? []).flatMap((child) => flatten(child, `${path}.`));
  return own ? [[path, own], ...nested] : nested;
}

/** An id that is not a UUID cannot exist, so the answer is 404. */
export const idParam = (what: string) => new ParseUUIDPipe({ exceptionFactory: () => notFound(what) });

const check = (name: string, message: string, validate: (value: unknown) => boolean) =>
  ValidateBy({ name, validator: { validate, defaultMessage: () => message } });

function combine(...decorators: PropertyDecorator[]): PropertyDecorator {
  return (target, key) => decorators.forEach((decorate) => decorate(target, key));
}

/** Trimmed text. Postgres cannot store a NUL character. */
export const Text = (min: number, max: number) =>
  combine(
    Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    Length(min, max, {
      message: min === 0 ? `Use at most ${max} characters.` : `Use ${min} to ${max} characters.`,
    }),
    check('noNul', 'Contains a character that is not allowed.', (v) => typeof v === 'string' && !v.includes('\0')),
  );

export const IsDay = () => check('isDay', 'Use a real date as YYYY-MM-DD.', isRealDate);

const INSTANT = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export const IsInstant = () =>
  check('isInstant', 'Use an ISO 8601 time with a time zone.', (value) => {
    const match = typeof value === 'string' ? INSTANT.exec(value) : null;
    return match !== null && isRealDate(match[1]) && !Number.isNaN(Date.parse(match[0]));
  });

/** Accepts `+91` or `0`, spaces and dashes. Stored as `+91XXXXXXXXXX`. */
export function normalisePhone(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const match = /^(?:\+91|0)?([6-9]\d{9})$/.exec(value.replace(/[\s-]/g, ''));
  return match ? `+91${match[1]}` : value;
}

export const Phone = () =>
  combine(
    Transform(({ value }) => normalisePhone(value)),
    check('phone', 'Use a 10-digit Indian mobile number.', (v) => typeof v === 'string' && /^\+91[6-9]\d{9}$/.test(v)),
  );

export class PageQuery {
  /** Any page past the end is empty, so a huge number is lowered to one that Postgres can calculate with. */
  @IsOptional() @Transform(({ value }) => Math.min(Number(value), MAX_INT)) @IsInt() @Min(1)
  page: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  pageSize: number = 12;
}

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };

export const offsetOf = (query: PageQuery) => (query.page - 1) * query.pageSize;
