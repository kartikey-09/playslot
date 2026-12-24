import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { CONFIG } from '../common/db.js';
import type { Config } from '../config.js';
import { GuestBody, LoginBody, RegisterBody } from './auth.dto.js';
import { AuthService, type Session } from './auth.service.js';
import { SESSION_COOKIE, sessionToken } from './guards.js';

@Controller('auth')
export class AuthController {
  private readonly cookie: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    @Inject(CONFIG) config: Config,
  ) {
    this.cookie = { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/' };
  }

  @Post('register')
  async register(@Body() body: RegisterBody, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.answer(await this.auth.register(body, sessionToken(req)), res);
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginBody, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.answer(await this.auth.login(body, sessionToken(req)), res);
  }

  @Post('guest')
  @HttpCode(200)
  async guest(@Body() body: GuestBody, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.answer(await this.auth.continueAsGuest(body, sessionToken(req)), res);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = sessionToken(req);
    if (token) await this.auth.endSession(token);
    res.clearCookie(SESSION_COOKIE, this.cookie);
  }

  @Get('me')
  async me(@Req() req: Request) {
    const token = sessionToken(req);
    return { user: token ? await this.auth.userOfSession(token) : null };
  }

  private answer({ user, token, days }: Session, res: Response) {
    res.cookie(SESSION_COOKIE, token, { ...this.cookie, maxAge: days * 24 * 60 * 60 * 1000 });
    return { user };
  }
}
