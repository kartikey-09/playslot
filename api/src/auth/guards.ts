import { type CanActivate, createParamDecorator, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError, signInFirst } from '../common/errors.js';
import { AuthService, type User } from './auth.service.js';

export const SESSION_COOKIE = 'playslot_session';

type SignedInRequest = Request & { user: User };

export function sessionToken(req: Request): string | null {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  return typeof token === 'string' && token !== '' ? token : null;
}

/** Lets guests in too: a guest is a user without a password. */
@Injectable()
export class SignedInGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SignedInRequest>();
    const token = sessionToken(request);
    const user = token && (await this.auth.userOfSession(token));
    if (!user) throw signInFirst();
    request.user = user;
    return true;
  }
}

@Injectable()
export class AdminGuard extends SignedInGuard {
  constructor(auth: AuthService) {
    super(auth);
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    const { user } = context.switchToHttp().getRequest<SignedInRequest>();
    if (user.role !== 'ADMIN') throw new ApiError('FORBIDDEN', 'Only an admin can do this.');
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<SignedInRequest>().user,
);
