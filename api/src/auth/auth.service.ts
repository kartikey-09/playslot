import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Db, isPgError, type Queryable } from '../common/db.js';
import { ApiError } from '../common/errors.js';
import type { GuestBody, LoginBody, RegisterBody } from './auth.dto.js';
import { hashPassword, verifyPassword } from './passwords.js';

export type User = { id: string; name: string; email: string; phone: string; role: 'GUEST' | 'USER' | 'ADMIN' };
/** The token goes into the cookie. Only its hash is stored. */
export type Session = { user: User; token: string; days: number };

const SESSION_DAYS = 30;
/** The cookie is all a guest has. */
const GUEST_SESSION_DAYS = 180;
const USER_COLUMNS = 'u.id, u.name, u.email, u.phone, u.role';

const hashToken = (token: string) => createHash('sha256').update(token).digest();

@Injectable()
export class AuthService {
  constructor(private readonly db: Db) {}

  /** With a guest session, that guest becomes the account and so keeps the bookings. */
  async register(body: RegisterBody, currentToken: string | null): Promise<Session> {
    const passwordHash = await hashPassword(body.password);
    const guest = await this.guestOfSession(currentToken);
    await this.removeExpiredSessions();
    const values = [body.name, body.email, body.phone, passwordHash];
    return this.db
      .transaction(async (tx) => {
        const converted = guest && (await tx.query<User>(
          `UPDATE users u SET name = $1, email = $2, phone = $3, password_hash = $4, role = 'USER'
           WHERE u.id = $5 AND u.role = 'GUEST' RETURNING ${USER_COLUMNS}`,
          [...values, guest.id],
        ))[0];
        if (converted) {
          await tx.query('DELETE FROM sessions WHERE user_id = $1', [converted.id]);
          return startSession(tx, converted, SESSION_DAYS);
        }
        const [created] = await tx.query<User>(
          `INSERT INTO users AS u (name, email, phone, password_hash) VALUES ($1, $2, $3, $4) RETURNING ${USER_COLUMNS}`,
          values,
        );
        return startSession(tx, created!, SESSION_DAYS);
      })
      .catch((error: unknown) => {
        if (isPgError(error, '23505', 'users_email_key')) {
          throw new ApiError('EMAIL_TAKEN', 'An account with this email already exists.');
        }
        throw error;
      });
  }

  /** With a guest session, the guest's bookings move to the account. */
  async login(body: LoginBody, currentToken: string | null): Promise<Session> {
    const [found] = await this.db.query<User & { passwordHash: string }>(
      `SELECT ${USER_COLUMNS}, u.password_hash AS "passwordHash" FROM users u
       WHERE lower(u.email) = $1 AND u.role <> 'GUEST'`,
      [body.email],
    );
    const matches = await verifyPassword(body.password, found?.passwordHash);
    if (!found || !matches) throw new ApiError('BAD_CREDENTIALS', 'Email or password is wrong.');
    const { passwordHash: _, ...user } = found;
    const guest = await this.guestOfSession(currentToken);
    await this.removeExpiredSessions();
    return this.db.transaction(async (tx) => {
      if (guest) await moveGuest(tx, guest.id, user.id);
      return startSession(tx, user, SESSION_DAYS);
    });
  }

  /** A current guest keeps the session. It is renewed, so that the cookie outlives the booking that follows. */
  async continueAsGuest(body: GuestBody, currentToken: string | null): Promise<Session> {
    const current = currentToken ? await this.userOfSession(currentToken) : null;
    const values = [body.name, body.email, body.phone];
    if (currentToken && current) {
      const [user] = await this.db.query<User>(
        `UPDATE users u SET name = $1, email = $2, phone = $3 WHERE u.id = $4 AND u.role = 'GUEST' RETURNING ${USER_COLUMNS}`,
        [...values, current.id],
      );
      if (!user) throw new ApiError('FORBIDDEN', 'You are already signed in.');
      await this.db.query('UPDATE sessions SET expires_at = now() + make_interval(days => $2) WHERE token_hash = $1', [
        hashToken(currentToken), GUEST_SESSION_DAYS,
      ]);
      return { user, token: currentToken, days: GUEST_SESSION_DAYS };
    }
    await this.removeExpiredSessions();
    return this.db.transaction(async (tx) => {
      const [user] = await tx.query<User>(
        `INSERT INTO users AS u (name, email, phone, role) VALUES ($1, $2, $3, 'GUEST') RETURNING ${USER_COLUMNS}`,
        values,
      );
      return startSession(tx, user!, GUEST_SESSION_DAYS);
    });
  }

  async endSession(token: string): Promise<void> {
    await this.db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  }

  async userOfSession(token: string): Promise<User | null> {
    const [user] = await this.db.query<User>(
      `SELECT ${USER_COLUMNS} FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [hashToken(token)],
    );
    return user ?? null;
  }

  private async guestOfSession(token: string | null): Promise<User | null> {
    const user = token ? await this.userOfSession(token) : null;
    return user?.role === 'GUEST' ? user : null;
  }

  private async removeExpiredSessions() {
    await this.db.query('DELETE FROM sessions WHERE expires_at <= now()');
  }
}

async function startSession(tx: Queryable, user: User, days: number): Promise<Session> {
  const token = randomBytes(32).toString('base64url');
  await tx.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))',
    [hashToken(token), user.id, days],
  );
  return { user, token, days };
}

async function moveGuest(tx: Queryable, guestId: string, accountId: string) {
  // Sorted, so that two sign-ins cannot wait for each other. A booking in progress holds one of these locks.
  const users = await tx.query<{ id: string; role: string }>(
    'SELECT id, role FROM users WHERE id = ANY($1) ORDER BY id FOR UPDATE',
    [[guestId, accountId]],
  );
  // The guest may have registered or signed in from another tab since.
  if (!users.some((user) => user.id === guestId && user.role === 'GUEST')) return;

  // A key that the account has used too is dropped, because keys are unique per user.
  await tx.query(
    `UPDATE reservations r SET created_by = $2, idempotency_key = CASE
       WHEN EXISTS (SELECT 1 FROM reservations o WHERE o.created_by = $2 AND o.idempotency_key = r.idempotency_key)
       THEN NULL ELSE r.idempotency_key END
     WHERE r.created_by = $1`,
    [guestId, accountId],
  );
  await tx.query('UPDATE reservations SET cancelled_by = $2 WHERE cancelled_by = $1', [guestId, accountId]);
  // Deletes the guest's sessions as well.
  await tx.query('DELETE FROM users WHERE id = $1', [guestId]);
}
