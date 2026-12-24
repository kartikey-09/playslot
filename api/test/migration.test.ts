import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import pg from 'pg';
import { hashPassword } from '../dist/auth/passwords.js';
import { cookieOf, databaseUrl, day, resetDatabase, startApp } from './support.ts';

test('a database from before guests and special hours is migrated and keeps its rows', async () => {
  await resetDatabase();
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query(await readFile(new URL('../migrations/001_init.sql', import.meta.url), 'utf8'));
  await client.query(`CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
                      INSERT INTO schema_migrations (name) VALUES ('001_init.sql')`);
  await client.query(`INSERT INTO users (email, name, phone, password_hash) VALUES ('old@test.example', 'Old', '+919876543210', $1)`, [
    await hashPassword('long-enough'),
  ]);
  const { rows } = await client.query(`
    WITH venue AS (INSERT INTO venues (name, address, area, city) VALUES ('Old venue', 'Road', 'Saket', 'Delhi') RETURNING id),
    court AS (INSERT INTO courts (venue_id, name, sport, slot_minutes) SELECT id, 'C', 'CRICKET', 120 FROM venue RETURNING id),
    hours AS (INSERT INTO court_hours (court_id, weekday, opens_min, closes_min, price_paise)
              SELECT id, weekday, 360, 480, 100 FROM court, generate_series(0, 6) AS weekday)
    INSERT INTO reservations (kind, court_id, start_at, end_at, created_by, code, contact_name, contact_phone, price_paise)
    SELECT 'BOOKING', court.id, now() + interval '1 day', now() + interval '26 hours', users.id, 'PS-OLD', 'Old', '+919876543210', 100
    FROM court, users RETURNING id`);
  await client.end();

  const app = await startApp();
  try {
    const login = await app.anyone('POST', '/auth/login', { email: 'old@test.example', password: 'long-enough' });
    assert.equal(login.body.user.role, 'USER');
    const { body } = await app.as(cookieOf(login))('GET', '/bookings');
    assert.deepEqual([body.total, body.items[0].id, body.items[0].venue.name], [1, rows[0].id, 'Old venue']);
    const { items } = (await app.anyone('GET', '/venues')).body;
    const availability = await app.anyone('GET', `/venues/${items[0].id}/availability?date=${day(9)}`);
    assert.equal(availability.body.courts[0].slots.length, 1);
    const admin = await app.admin();
    assert.equal((await admin.call('GET', '/admin/bookings')).body.items[0].userEmail, 'old@test.example');
    // Refused by the old schema: a user without a password, with an email that is in use.
    assert.equal((await app.guest({ email: 'old@test.example' })).email, 'old@test.example');
  } finally {
    await app.close();
  }
});
