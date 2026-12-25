import { Router } from 'express';
import { parse } from '../common/validation.js';
import { guestBody, loginBody, registerBody } from './auth.schemas.js';
import { continueAsGuest, endSession, login, register, userOfSession } from './auth.service.js';
import { SESSION_COOKIE, sessionToken } from './guards.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function authRoutes(db, config, limits) {
  const router = Router();
  const cookie = { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/' };

  const answer = (res, { user, token, days }, status) => {
    res.cookie(SESSION_COOKIE, token, { ...cookie, maxAge: days * DAY_MS });
    res.status(status).json({ user });
  };

  router.post('/register', limits.credentialsPerIp, limits.credentials, async (req, res) => {
    answer(res, await register(db, parse(registerBody, req.body), sessionToken(req)), 201);
  });

  router.post('/login', limits.credentialsPerIp, limits.credentials, async (req, res) => {
    answer(res, await login(db, parse(loginBody, req.body), sessionToken(req)), 200);
  });

  router.post('/guest', limits.credentialsPerIp, async (req, res) => {
    answer(res, await continueAsGuest(db, parse(guestBody, req.body), sessionToken(req)), 200);
  });

  router.post('/logout', async (req, res) => {
    const token = sessionToken(req);
    if (token) await endSession(db, token);
    res.clearCookie(SESSION_COOKIE, cookie);
    res.status(204).end();
  });

  router.get('/me', async (req, res) => {
    const token = sessionToken(req);
    res.json({ user: token ? await userOfSession(db, token) : null });
  });

  return router;
}
