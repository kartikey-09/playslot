import validator from 'validator';
import { z } from 'zod';
import { ApiError, notFound } from './errors.js';
import { isRealDate } from './time.js';

/** Largest value of a Postgres integer. */
export const MAX_INT = 2_147_483_647;

/** Returns the cleaned input without unknown keys, or throws VALIDATION with one message per field. */
export function parse(schema, input) {
  const result = schema.safeParse(Array.isArray(input) ? {} : (input ?? {}));
  if (result.success) return result.data;
  const fields = {};
  // Nested fields are joined with dots: `hours.0.opens`.
  for (const issue of result.error.issues) fields[issue.path.join('.')] ??= issue.message;
  throw new ApiError('VALIDATION', 'Check the highlighted fields.', fields);
}

/** `rules` are pairs of test and message. Only the first broken one is reported. */
export const field = (rules, clean = (value) => value) =>
  z.any().transform(clean).superRefine((value, ctx) => {
    const broken = rules.find(([test]) => !test(value));
    if (broken) ctx.addIssue({ code: 'custom', message: broken[1] });
  });

/** Skips the rules when the value is missing or null. */
export const optional = (schema, fallback) => schema.nullish().transform((value) => value ?? fallback);

const isText = (value) => typeof value === 'string';

export const isUuid = (value) => isText(value) && validator.isUUID(value, 'all');

/** An id that is not a UUID cannot exist, so the answer is 404. */
export function idParam(req, what) {
  if (!isUuid(req.params.id)) throw notFound(what);
  return req.params.id;
}

export const uuid = (message) => field([[isUuid, message]]);

/** Counts an emoji as one character. */
export const hasLength = (min, max) => (value) => isText(value) && validator.isLength(value, { min, max });

/** Trimmed text. Postgres cannot store a NUL character. */
export const text = (min, max) =>
  field(
    [
      [hasLength(min, max), min === 0 ? `Use at most ${max} characters.` : `Use ${min} to ${max} characters.`],
      [(value) => !value.includes('\0'), 'Contains a character that is not allowed.'],
    ],
    (value) => (isText(value) ? value.trim() : value),
  );

export const matching = (pattern, message) => field([[(value) => isText(value) && pattern.test(value), message]]);

export const oneOf = (values, message) => field([[(value) => values.includes(value), message]]);

export const bool = (name) => field([[(value) => typeof value === 'boolean', `${name} must be a boolean value`]]);

export const integer = (name, min, max, clean) =>
  field(
    [
      [(value) => max === undefined || (typeof value === 'number' && value <= max), `${name} must not be greater than ${max}`],
      [(value) => value >= min, `${name} must not be less than ${min}`],
      [Number.isInteger, `${name} must be an integer number`],
    ],
    clean,
  );

export const day = () => field([[isRealDate, 'Use a real date as YYYY-MM-DD.']]);

const INSTANT = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

function isInstant(value) {
  const match = isText(value) ? INSTANT.exec(value) : null;
  return match !== null && isRealDate(match[1]) && !Number.isNaN(Date.parse(match[0]));
}

export const instant = () => field([[isInstant, 'Use an ISO 8601 time with a time zone.']]);

/** Accepts `+91` or `0`, spaces and dashes. Stored as `+91XXXXXXXXXX`. */
function normalisePhone(value) {
  if (!isText(value)) return value;
  const match = /^(?:\+91|0)?([6-9]\d{9})$/.exec(value.replace(/[\s-]/g, ''));
  return match ? `+91${match[1]}` : value;
}

export const phone = () =>
  field(
    [[(value) => isText(value) && /^\+91[6-9]\d{9}$/.test(value), 'Use a 10-digit Indian mobile number.']],
    normalisePhone,
  );

export const email = () =>
  field(
    [
      [(value) => isText(value) && validator.isEmail(value), 'Enter an email address.'],
      [hasLength(0, 254), 'Use at most 254 characters.'],
    ],
    (value) => (isText(value) ? value.trim().toLowerCase() : value),
  );

export const httpsUrl = () =>
  field([
    [
      (value) => isText(value) && validator.isURL(value, { protocols: ['https'], require_protocol: true }),
      'Use an https:// address.',
    ],
    [hasLength(0, 2000), 'Use at most 2000 characters.'],
  ]);

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A list of objects. Reports the list itself and every broken value inside it: `hours`, `hours.0.opens`. */
export function list(name, item, max) {
  const ownMessage = (value) => {
    if (!Array.isArray(value)) return `${name} must be an array`;
    if (value.length > max) return `${name} must contain no more than ${max} elements`;
    return value.every(isObject) ? null : `each value in ${name} must be an object`;
  };
  const issuesInside = (value, path) => {
    if (Array.isArray(value)) return value.flatMap((inner, index) => issuesInside(inner, [...path, index]));
    if (!isObject(value)) {
      return [{ path, message: `each value in nested property ${name} must be either object or array` }];
    }
    const issues = item.safeParse(value).error?.issues ?? [];
    return issues.map((issue) => ({ path: [...path, ...issue.path], message: issue.message }));
  };
  return z
    .any()
    .superRefine((value, ctx) => {
      const message = ownMessage(value);
      if (message) ctx.addIssue({ code: 'custom', path: [], message });
      if (value === null || value === undefined) return;
      for (const issue of issuesInside(value, [])) ctx.addIssue({ code: 'custom', ...issue });
    })
    .transform((value) => value.map((inner) => item.parse(inner)));
}

/** Spread into the schema of every list request. */
export const pageFields = {
  // Any page past the end is empty, so a huge number is lowered to one that Postgres can calculate with.
  page: optional(integer('page', 1, undefined, (value) => Math.min(Number(value), MAX_INT)), 1),
  pageSize: optional(integer('pageSize', 1, 50, Number), 12),
};

export const offsetOf = (query) => (query.page - 1) * query.pageSize;
