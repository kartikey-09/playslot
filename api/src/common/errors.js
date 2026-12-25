const STATUS = {
  VALIDATION: 400,
  INVALID_SLOT: 400,
  UNAUTHENTICATED: 401,
  BAD_CREDENTIALS: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  SLOT_TAKEN: 409,
  PRICE_CHANGED: 409,
  BOOKING_LIMIT: 409,
  NOT_CANCELLABLE: 409,
  EMAIL_TAKEN: 409,
  DUPLICATE_NAME: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

export class ApiError extends Error {
  /** `fields` maps the name of an input to its message, only for VALIDATION. */
  constructor(code, message, fields, status = STATUS[code]) {
    super(message);
    this.code = code;
    this.fields = fields;
    this.status = status;
  }
}

export const notFound = (what) => new ApiError('NOT_FOUND', `${what} not found.`);

export const signInFirst = () => new ApiError('UNAUTHENTICATED', 'Sign in to continue.');

export const invalid = (field, message) => new ApiError('VALIDATION', message, { [field]: message });

export const tooManyRequests = () =>
  new ApiError('RATE_LIMITED', 'Too many requests. Wait a minute and try again.');

/** Express recognises an error handler by its four parameters. */
export const errorHandler = (logger) => (error, req, res, _next) => {
  const answer = toApiError(error);
  if (answer.status >= 500) {
    // Postgres puts row values in `detail`, so only the message, code and stack are logged.
    const { code, message, stack } = error ?? {};
    logger.error({ requestId: req.requestId, code, message, stack }, 'error');
  }
  if (res.headersSent) {
    res.end();
    return;
  }
  res.status(answer.status).json({ code: answer.code, message: answer.message, fields: answer.fields });
};

/** Errors of Express and its parsers carry a `status`. */
function toApiError(error) {
  if (error instanceof ApiError) return error;
  const status = Number(error?.status);
  if (status === 404) return new ApiError('NOT_FOUND', 'Not found.');
  if (status >= 400 && status < 500) return new ApiError('VALIDATION', 'The request could not be read.');
  return new ApiError('INTERNAL', 'Something went wrong. Try again.');
}
