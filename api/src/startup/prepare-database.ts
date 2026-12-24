import { readdir, readFile } from 'node:fs/promises';
import type { LoggerService } from '@nestjs/common';
import pg from 'pg';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import type { Config } from '../config.js';
import { seedDemo } from './demo-data.js';

const MIGRATIONS = new URL('../../migrations/', import.meta.url);
/** Any fixed number, the same in every instance. */
const STARTUP_LOCK = 7_529_001;

/** Migrations, admin account and demo data. One lock covers all three, so several instances can start together. */
export async function prepareDatabase(config: Config, logger?: LoggerService): Promise<void> {
  const client = new pg.Client({ connectionString: config.databaseUrl, connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    // Closing the connection releases the lock.
    await client.query('SELECT pg_advisory_lock($1)', [STARTUP_LOCK]);
    await migrate(client, logger);
    if (config.admin) await applyAdmin(client, config.admin, logger);
    if (config.seedDemo) await inTransaction(client, () => seedDemo(client));
  } finally {
    await client.end();
  }
}

async function migrate(client: pg.Client, logger?: LoggerService) {
  await client.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
  );
  const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map((row) => row.name));
  const files = (await readdir(MIGRATIONS)).filter((name) => name.endsWith('.sql')).sort();
  for (const name of files.filter((file) => !applied.has(file))) {
    const sql = await readFile(new URL(name, MIGRATIONS), 'utf8');
    await inTransaction(client, async () => {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    });
    logger?.log(`Applied migration ${name}`, 'startup');
  }
}

/** ADMIN_PASSWORD owns the password of this admin: a new value replaces the old one and ends the open sessions. */
async function applyAdmin(client: pg.Client, admin: { email: string; password: string }, logger?: LoggerService) {
  const { rows } = await client.query<{ id: string; role: string; passwordHash: string }>(
    `SELECT id, role, password_hash AS "passwordHash" FROM users WHERE lower(email) = $1 AND role <> 'GUEST'`,
    [admin.email],
  );
  const account = rows[0];
  if (!account) {
    await client.query(`INSERT INTO users (email, name, phone, password_hash, role) VALUES ($1, 'Admin', '', $2, 'ADMIN')`, [
      admin.email,
      await hashPassword(admin.password),
    ]);
    return;
  }
  if (account.role !== 'ADMIN') {
    // Not promoted: a player could have registered this address before the admin was configured.
    logger?.warn('ADMIN_EMAIL belongs to a player account. No admin was created.', 'startup');
    return;
  }
  if (await verifyPassword(admin.password, account.passwordHash)) return;

  const passwordHash = await hashPassword(admin.password);
  await inTransaction(client, async () => {
    await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, account.id]);
    await client.query('DELETE FROM sessions WHERE user_id = $1', [account.id]);
  });
  logger?.log('ADMIN_PASSWORD changed: the admin password was replaced and the sessions of the admin ended.', 'startup');
}

async function inTransaction(client: pg.Client, work: () => Promise<void>) {
  await client.query('BEGIN');
  try {
    await work();
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
