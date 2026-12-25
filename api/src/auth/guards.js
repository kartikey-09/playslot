import { ApiError, signInFirst } from '../common/errors.js';
import { userOfSession } from './auth.service.js';

export const SESSION_COOKIE = 'playslot_session';

export function sessionToken(req) {
  const token = req.cookies?.[SESSION_COOKIE];
  return typeof token === 'string' && token !== '' ? token : null;
}

/** Sets `req.user`. Lets guests in too: a guest is a user without a password. */
export const signedIn = (db) => async (req, _res, next) => {
  const token = sessionToken(req);
  const user = token && (await userOfSession(db, token));
  if (!user) throw signInFirst();
  req.user = user;
  next();
};

/** Comes after `signedIn`. */
export function adminOnly(req, _res, next) {
  if (req.user.role !== 'ADMIN') throw new ApiError('FORBIDDEN', 'Only an admin can do this.');
  next();
}
