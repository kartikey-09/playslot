import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { loadConfig } from '../dist/config.js';
import { prepareDatabase } from '../dist/startup/prepare-database.js';
import { ADMIN, type App, assertError, resetDatabase, startApp, tally, testEnv } from './support.ts';

let app: App;
let webDist: string;

before(async () => {
  webDist = await mkdtemp(join(tmpdir(), 'playslot-web-'));
  await mkdir(join(webDist, 'assets'));
  await writeFile(join(webDist, 'index.html'), '<title>PlaySlot</title>');
  await writeFile(join(webDist, 'assets', 'app-1a2b.js'), '1');
  await resetDatabase();
  // Three instances start together on an empty database.
  const config = loadConfig({ ...testEnv, SEED_DEMO: 'true' });
  await Promise.all([prepareDatabase(config), prepareDatabase(config), prepareDatabase(config)]);
  app = await startApp({ RATE_LIMIT: 'on', WEB_DIST: webDist, SEED_DEMO: 'true' });
});
after(async () => {
  await app.close();
  await rm(webDist, { recursive: true });
});

test('instances that start together migrate, create the admin and seed once', async () => {
  const [counts] = await app.sql(`SELECT (SELECT count(*)::int FROM schema_migrations) AS migrations,
    (SELECT count(*)::int FROM venues) AS venues, (SELECT count(*)::int FROM users WHERE role = 'ADMIN') AS admins`);
  const files = await readdir(new URL('../migrations/', import.meta.url));
  assert.deepEqual(counts, { migrations: files.length, venues: 8, admins: 1 });
  const { body } = await app.anyone('GET', '/venues/filters');
  assert.equal(body.sports.length, 8);
  assert.deepEqual(body.cities, ['Bengaluru', 'Delhi', 'Gurugram', 'Mumbai', 'Noida']);
});

/** Starts `instances` at the same time and returns what they logged. */
async function restart(env: Record<string, string>, instances = 1) {
  const lines: string[] = [];
  const write = (message: unknown) => void lines.push(JSON.stringify(message));
  const config = loadConfig({ ...testEnv, ...env });
  await Promise.all(Array.from({ length: instances }, () => prepareDatabase(config, { log: write, warn: write, error: write })));
  return lines;
}

test('ADMIN_PASSWORD owns the admin password: a change replaces it and ends the sessions of that admin', async () => {
  const admin = await app.admin();
  const player = await app.player();
  assert.deepEqual(await restart({}), []);
  assert.equal((await admin.call('GET', '/admin/venues')).status, 200, 'the same password keeps the session');

  const changed = 'another-password';
  const lines = await restart({ ADMIN_PASSWORD: changed }, 3);
  assert.equal(lines.length, 1, 'one instance makes the change');
  assert.doesNotMatch(lines[0]!, /another-password/);
  assertError(await admin.call('GET', '/admin/venues'), 401, 'UNAUTHENTICATED');
  assertError(await app.anyone('POST', '/auth/login', ADMIN), 401, 'BAD_CREDENTIALS');
  assert.equal((await app.anyone('POST', '/auth/login', { ...ADMIN, password: changed })).status, 200);
  assert.equal((await player.call('GET', '/bookings')).status, 200, 'other sessions stay');
});

test('a player who has the admin email stays a player with their own password', async () => {
  const player = await app.player();
  const lines = await restart({ ADMIN_EMAIL: player.email, ADMIN_PASSWORD: 'another-password' });
  assert.equal(lines.length, 1);
  assert.equal((await player.call('GET', '/auth/me')).body.user.role, 'USER');
  assert.equal((await app.anyone('POST', '/auth/login', { email: player.email, password: 'long-enough' })).status, 200);
});

test('a guest who typed the admin email does not stop the admin account', async () => {
  const email = 'next-admin@test.example';
  await app.guest({ email });
  await restart({ ADMIN_EMAIL: email });
  const { body } = await app.anyone('POST', '/auth/login', { email, password: ADMIN.password });
  assert.equal(body.user.role, 'ADMIN');
});

test('failures outside the controllers use the error shape', async () => {
  assertError(await app.anyone('GET', '/nothing-here'), 404, 'NOT_FOUND');
  assertError(await app.anyone('GET', '/venues/not-a-uuid'), 404, 'NOT_FOUND');
  assertError(await app.anyone('GET', '/venues/%ZZ'), 400, 'VALIDATION');
  assertError(await app.anyone('GET', '/venues?q=%00'), 400, 'VALIDATION');
  assertError(await app.anyone('GET', '/venues?q=a&q=b'), 400, 'VALIDATION');
  assertError(await app.anyone('POST', '/auth/login', '{"email":'), 400, 'VALIDATION');
  assertError(await app.anyone('POST', '/auth/login', []), 400, 'VALIDATION');
  assertError(await app.anyone('POST', '/auth/login', { email: { toString: null }, password: 'x' }), 400, 'VALIDATION');
  assertError(await app.anyone('POST', '/auth/login'), 400, 'VALIDATION');
  assertError(await app.anyone('POST', '/auth/login', { email: 'a'.repeat(200_000) }), 400, 'VALIDATION');
});

test('the web app is served beside the API', async () => {
  const get = (path: string) => fetch(app.origin + path);
  const page = await get('/admin/venues');
  assert.match(await page.text(), /PlaySlot/);
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  assert.equal((await get('/')).headers.get('cache-control'), 'no-cache');
  assert.match((await get('/assets/app-1a2b.js')).headers.get('cache-control')!, /immutable/);
  assert.equal((await get('/assets/gone.js')).status, 404);
  assert.equal((await get('/api/health')).status, 200);

  const policy = page.headers.get('content-security-policy')!;
  assert.match(policy, /img-src 'self' https: data:/);
  assert.match(policy, /style-src 'self' 'unsafe-inline'/);
  assert.doesNotMatch(policy, /upgrade-insecure-requests/);
});

test('login is limited per email, everything else per IP', async () => {
  const attempt = (email: string) => app.anyone('POST', '/auth/login', { email, password: 'wrong-password' });
  const answers = [];
  for (let i = 0; i < 11; i++) answers.push(await attempt(i % 2 ? 'target@test.example' : ' TARGET@test.example'));
  assert.deepEqual(tally(answers), { BAD_CREDENTIALS: 10, RATE_LIMITED: 1 });
  assertError(await attempt('someone-else@test.example'), 401, 'BAD_CREDENTIALS');

  // Two routes share one budget of 300.
  const many = [];
  for (let i = 0; i < 300; i++) many.push(await app.anyone('GET', i % 2 ? '/venues/filters' : '/auth/me'));
  assert.ok((tally(many).RATE_LIMITED ?? 0) > 0);
  assert.equal((await app.anyone('GET', '/health')).status, 200);
});

test('login and register together are limited per IP, whatever the email', async () => {
  const fresh = await startApp({ RATE_LIMIT: 'on' });
  try {
    const answers = [];
    for (let i = 0; i < 32; i++) {
      answers.push(await fresh.anyone('POST', i % 2 ? '/auth/login' : '/auth/register', { email: `new-${i}@test.example` }));
    }
    assert.deepEqual(tally(answers), { VALIDATION: 30, RATE_LIMITED: 2 });
    assert.equal((await fresh.anyone('GET', '/venues')).status, 200, 'browsing goes on');
  } finally {
    await fresh.close();
  }
});

test('guests count per IP, not per email', async () => {
  const fresh = await startApp({ RATE_LIMIT: 'on' });
  try {
    const answers = [];
    for (let i = 0; i < 32; i++) answers.push(await fresh.anyone('POST', '/auth/guest', { email: 'same@test.example' }));
    assert.deepEqual(tally(answers), { VALIDATION: 30, RATE_LIMITED: 2 });
  } finally {
    await fresh.close();
  }
});

test('settings are checked at start', () => {
  const production = { DATABASE_URL: 'postgres://db/x', NODE_ENV: 'production', ADMIN_EMAIL: 'a@b.co', ADMIN_PASSWORD: 'twelve-chars' };
  const config = loadConfig({ ...production, RATE_LIMIT: 'off', COOKIE_SECURE: '' });
  assert.deepEqual([config.rateLimit, config.cookieSecure], [true, true]);
  assert.throws(() => loadConfig({ ...production, ADMIN_PASSWORD: 'eleven-char' }), /at least 12/);
  assert.throws(() => loadConfig({ ...production, ADMIN_PASSWORD: '' }), /required in production/);
  assert.throws(() => loadConfig({ ...production, ADMIN_EMAIL: undefined }), /required in production/);
  assert.throws(() => loadConfig({ PORT: 'http', TRUST_PROXY: 'yes', SEED_DEMO: '1' }), /DATABASE_URL[^]*PORT[^]*TRUST_PROXY[^]*SEED_DEMO/);
});
