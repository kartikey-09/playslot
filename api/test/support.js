import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connect, createServer,  } from 'node:net';
import { basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { addDays, atMinute, dateInIndia } from '../src/common/time.js';
import { loadConfig } from '../src/config.js';
import { prepareDatabase } from '../src/startup/prepare-database.js';

const baseUrl = new URL(process.env.TEST_DATABASE_URL ?? 'postgres://postgres:dev@127.0.0.1:5450/playslot_test');
/** Test files run at the same time, so each has its own database: `playslot_admin_test`. */
const suite = basename(process.argv[1], '.test.js');
export const databaseUrl = Object.assign(new URL(baseUrl), { pathname: baseUrl.pathname.replace(/_test$/, `_${suite}_test`) }).href;
export const ADMIN = { email: 'admin@test.example', password: 'admin-password-1' };

export const testEnv = {
  DATABASE_URL: databaseUrl,
  NODE_ENV: 'test',
  ADMIN_EMAIL: ADMIN.email,
  ADMIN_PASSWORD: ADMIN.password,
  RATE_LIMIT: 'off',
};

/** Empties the test database. Refuses any database whose name does not end in `_test`. */
export async function resetDatabase() {
  const name = new URL(databaseUrl).pathname.slice(1);
  assert.match(name, /^\w+_test$/, `refusing to reset database "${name}"`);
  const server = new pg.Client({ connectionString: Object.assign(new URL(databaseUrl), { pathname: '/postgres' }).href });
  await server.connect();
  const { rowCount } = await server.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (!rowCount) await server.query(`CREATE DATABASE ${name}`);
  await server.end();

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query('SET client_min_messages = warning; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await client.end();
}

export async function startApp(env = {}, changes = {}) {
  const config = { ...loadConfig({ ...testEnv, ...env }), ...changes };
  await prepareDatabase(config);
  const app = await createApp(config, false);
  await app.listen(0, '127.0.0.1');
  const origin = `http://127.0.0.1:${(app.getHttpServer().address()).port}`;
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });

  const as = (cookie) => async (method, path, body, headers = {}) => {
    const response = await fetch(`${origin}/api${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
  };
  const anyone = as(null);

  const signIn = async (path, body) => {
    const answer = await anyone('POST', path, body);
    assert.ok(answer.status < 300, JSON.stringify(answer.body));
    return { ...answer.body.user, call: as(cookieOf(answer)), cookie: cookieOf(answer) };
  };

  return {
    origin,
    as,
    anyone,
    sql: (text, values = []) => pool.query(text, values).then((result) => result.rows),
    /** Runs `work` while another connection holds the lock that `text` takes. */
    locked: async (text, values, work) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(text, values);
        await work();
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    },
    /** Waits until exactly `count` connections of this test file wait for a lock. */
    waiting: async (count) => {
      for (let i = 0; i < 300; i++) {
        const { rows } = await pool.query(
          `SELECT count(*)::int AS total FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        if (rows[0].total === count) return;
        await sleep(10);
      }
      assert.fail(`never saw ${count} connections waiting for a lock`);
    },
    guest: (changes = {}) =>
      signIn('/auth/guest', { name: 'Test Guest', email: `${randomUUID()}@test.example`, phone: '9876543210', ...changes }),
    player: () =>
      signIn('/auth/register', {
        name: 'Test Player', email: `${randomUUID()}@test.example`, phone: '9876543210', password: 'long-enough',
      }),
    admin: () => signIn('/auth/login', ADMIN),
    close: async () => {
      await pool.end();
      await app.close();
    },
  };
}

export const cookieOf = (answer) => answer.headers.getSetCookie()[0].split(';')[0];

export const everyDay = (opens, closes, pricePaise) =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens, closes, pricePaise }));

export const PRICE = 50_000;

export const venueBody = (changes = {}) => ({
  name: `Venue ${randomUUID().slice(0, 8)}`, description: 'Text', address: '1 Test Road', area: 'Saket', city: 'Delhi',
  imageUrl: null, active: true, ...changes,
});

export const courtBody = (changes = {}) => ({
  name: 'Court 1', sport: 'BADMINTON', slotMinutes: 60, active: true, hours: everyDay('00:00', '24:00', PRICE), ...changes,
});

/** A venue with one court, open all day, so results do not depend on when the tests run. */
export async function makeCourt(admin, changes = {}) {
  const venue = await admin.call('POST', '/admin/venues', venueBody());
  const court = await admin.call('POST', `/admin/venues/${venue.body.id}/courts`, courtBody(changes));
  assert.equal(court.status, 201, JSON.stringify(court.body));
  return { venueId: venue.body.id, courtId: court.body.id  };
}

export const day = (offset) => addDays(dateInIndia(new Date()), offset);
export const at = (offset, hour) => atMinute(day(offset), hour * 60).toISOString();

export const bookingBody = (courtId, startAt, changes = {}) => ({
  courtId, startAt, expectedPricePaise: PRICE, contactName: 'Asha', contactPhone: '+91 98765-43210', ...changes,
});

export const book = (player, courtId, startAt, changes = {}, key = randomUUID()) =>
  player.call('POST', '/bookings', bookingBody(courtId, startAt, changes), { 'Idempotency-Key': key });

export function assertError(answer, status, code) {
  assert.deepEqual([answer.status, answer.body?.code], [status, code], JSON.stringify(answer.body));
  assert.equal(typeof answer.body.message, 'string');
}

/** Counts answers by code, or by status when they succeeded: `{ '201': 1, SLOT_TAKEN: 24 }`. */
export function tally(answers) {
  const counts = {};
  for (const { status, body } of answers) {
    const key = body?.code && status >= 400 ? body.code : String(status);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/** A way to the database that a test can cut off or freeze. */
export async function databaseProxy() {
  const target = new URL(databaseUrl);
  const sockets = new Set();
  let frozen = false;
  const proxy = createServer((client) => {
    sockets.add(client.on('error', () => {}));
    if (frozen) return;
    const server = connect(Number(target.port), target.hostname);
    sockets.add(server.on('error', () => {}));
    client.pipe(server).pipe(client);
  });
  const listen = (port) => new Promise((done) => proxy.listen(port, '127.0.0.1', done));
  const stop = async () => {
    const closed = new Promise((done) => proxy.close(done));
    sockets.forEach((socket) => socket.destroy());
    sockets.clear();
    await closed;
  };
  await listen(0);
  const { port } = proxy.address();
  return {
    url: Object.assign(new URL(databaseUrl), { host: `127.0.0.1:${port}` }).href,
    stop,
    start: () => listen(port),
    /** Connections stay open and get no answer. New ones work again after `thaw`, the old ones never do. */
    freeze: () => {
      frozen = true;
      sockets.forEach((socket) => socket.unpipe().pause());
    },
    thaw: () => {
      frozen = false;
    },
  };
}
