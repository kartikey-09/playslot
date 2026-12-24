import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';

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
} as const;

export type ErrorCode = keyof typeof STATUS;

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
    readonly status: number = STATUS[code],
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new ApiError('NOT_FOUND', `${what} not found.`);

export const signInFirst = () => new ApiError('UNAUTHENTICATED', 'Sign in to continue.');

export const invalid = (field: string, message: string) => new ApiError('VALIDATION', message, { [field]: message });

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('error');

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const answer = toApiError(error);
    if (answer.status >= 500) this.log(error, http.getRequest<Request>().requestId);
    if (response.headersSent) {
      response.end();
      return;
    }
    response.status(answer.status).json({ code: answer.code, message: answer.message, fields: answer.fields });
  }

  /** Postgres puts row values in `detail`, so only the message, code and stack are logged. */
  private log(error: unknown, requestId: string) {
    const { message, stack, code } = error as { message?: string; stack?: string; code?: string };
    this.logger.error({ requestId, code, message, stack });
  }
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const status = error instanceof HttpException ? error.getStatus() : Number((error as { status?: number })?.status);
  if (status === 404) return new ApiError('NOT_FOUND', 'Not found.');
  if (status === 429) return new ApiError('RATE_LIMITED', 'Too many requests. Wait a minute and try again.');
  if (status >= 400 && status < 500) return new ApiError('VALIDATION', 'The request could not be read.');
  return new ApiError('INTERNAL', 'Something went wrong. Try again.');
}
