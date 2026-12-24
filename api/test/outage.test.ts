import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { type AddressInfo, createServer } from 'node:net';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { type App, assertError, at, book, databaseProxy, makeCourt, resetDatabase, startApp, testEnv } from './support.ts';

const QUERY_TIMEOUT_MS = 1_000;

let app: App;
let database: Awaited<ReturnType<typeof databaseProxy>>;

before(async () => {
  await resetDatabase();
  database = await databaseProxy();
  app = await startApp({ DATABASE_URL: database.url }, { queryTimeoutMs: QUERY_TIMEOUT_MS });
});
after(async () => {
  await database.stop();
  await app.close();
});

test('health answers 503 while the database is down, and recovers', async () => {
  assert.equal((await app.anyone('GET', '/health')).status, 200);
  await database.stop();
  assertError(await app.anyone('GET', '/health'), 503, 'INTERNAL');
  assertError(await app.anyone('GET', '/venues'), 500, 'INTERNAL');
  await database.start();
  assert.equal((await app.anyone('GET', '/health')).status, 200);
});

test('a database that stops answering fails the request, and its connection is not used again', { timeout: 10_000 }, async () => {
  // One request after the other uses one connection, so the frozen one is the only one.
  assert.equal((await app.anyone('GET', '/venues')).status, 200);
  database.freeze();
  assertError(await app.anyone('GET', '/venues'), 500, 'INTERNAL');
  database.thaw();
  assert.equal((await app.anyone('GET', '/venues')).status, 200);
});

test('a booking that waits too long fails after one timeout, and its connection is not used again', { timeout: 10_000 }, async () => {
  const player = await app.player();
  const { courtId } = await makeCourt(await app.admin());
  await app.locked('SELECT 1 FROM courts WHERE id = $1 FOR UPDATE', [courtId], async () => {
    const started = performance.now();
    assertError(await book(player, courtId, at(1, 9)), 500, 'INTERNAL');
    // Waiting for a ROLLBACK on the same connection would take a second timeout.
    assert.ok(performance.now() - started < 1.8 * QUERY_TIMEOUT_MS);
  });
  assert.equal((await book(player, courtId, at(1, 9))).status, 201);
});

test('the process stops within 10 seconds while the database does not answer', { timeout: 30_000 }, async () => {
  const placeholder = createServer().listen(0, '127.0.0.1');
  await once(placeholder, 'listening');
  const { port } = placeholder.address() as AddressInfo;
  placeholder.close();

  const main = fileURLToPath(new URL('../dist/main.js', import.meta.url));
  const server = spawn(process.execPath, [main], {
    env: { ...testEnv, DATABASE_URL: database.url, PORT: String(port) },
    stdio: 'ignore',
  });
  try {
    const health = () => fetch(`http://127.0.0.1:${port}/api/health`).then((answer) => answer.ok, () => false);
    while (!(await health())) await sleep(50);
    database.freeze();
    void health();
    await sleep(200);
    server.kill('SIGTERM');
    const stopped = await Promise.race([once(server, 'exit').then(() => true), sleep(10_000, false, { ref: false })]);
    assert.ok(stopped, 'still running after 10 seconds');
  } finally {
    server.kill('SIGKILL');
    database.thaw();
  }
});
