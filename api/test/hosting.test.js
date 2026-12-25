import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { assertError, resetDatabase, startApp, tally, testEnv } from './support.js';

/** Stands in for the `next` package. The page /calls-api asks our API, as a page rendered on the server does. */
const FAKE_NEXT = `
module.exports = (options) => {
  const web = { options, seen: [], closed: 0 };
  globalThis.fakeNext = web;
  const env = { url: process.env.API_URL, key: process.env.INTERNAL_KEY };
  return {
    prepare: async () => { web.prepared = true; },
    getRequestHandler: () => async (req, res) => {
      web.seen.push({ url: req.url, headers: { ...req.headers } });
      if (req.url !== '/calls-api') return res.end('<title>PlaySlot</title>');
      const answer = await fetch(env.url + '/venues', { headers: { 'x-internal-key': env.key } });
      res.end('api answered ' + answer.status);
    },
    close: async () => { web.closed += 1; console.log('web closed'); },
  };
};`;

let webDir;

before(async () => {
  webDir = await mkdtemp(join(tmpdir(), 'playslot-web-'));
  await mkdir(join(webDir, 'node_modules', 'next'), { recursive: true });
  await writeFile(join(webDir, 'package.json'), '{}');
  await writeFile(join(webDir, 'node_modules', 'next', 'index.js'), FAKE_NEXT);
  await resetDatabase();
});
after(() => rm(webDir, { recursive: true }));

/** Runs `work` with an app of its own, because limits are counted per app. */
async function withWeb(work) {
  const app = await startApp({ RATE_LIMIT: 'on', WEB_DIR: webDir });
  try {
    await work(app, globalThis.fakeNext);
  } finally {
    await app.close();
  }
}

/** `fetch` would tidy up the path before sending it. */
async function getRaw(origin, path) {
  const [response] = await once(request(origin, { path }).end(), 'response');
  response.resume();
  return response.statusCode;
}

const times = async (count, call) => {
  const answers = [];
  for (let i = 0; i < count; i++) answers.push(await call());
  return answers;
};

test('pages come from Next.js, with the same fresh nonce in the request and the response', () =>
  withWeb(async (app, web) => {
    assert.deepEqual([web.options, web.prepared], [{ dev: false, dir: webDir }, true]);
    const page = await fetch(`${app.origin}/admin/venues`, { headers: { 'Content-Security-Policy': "script-src 'nonce-mine'" } });
    assert.match(await page.text(), /PlaySlot/);
    const policy = page.headers.get('content-security-policy');
    assert.equal(web.seen[0].url, '/admin/venues');
    assert.equal(web.seen[0].headers['content-security-policy'], policy);

    const nonce = /script-src 'self' 'nonce-([\w+/]{22}==)'/;
    const second = (await fetch(app.origin)).headers.get('content-security-policy');
    assert.notEqual(nonce.exec(policy)[1], nonce.exec(second)[1]);

    assert.match(policy, /img-src 'self' https: data:/);
    assert.match(policy, /style-src 'self' 'unsafe-inline'/);
    assert.doesNotMatch(policy, /upgrade-insecure-requests/);
  }));

test('API paths and the image optimiser never reach Next.js', () =>
  withWeb(async (app, web) => {
    for (const path of ['', '/', '/nothing-here', '/venues/x/y', '/_next/static/a.js']) {
      assertError(await app.anyone('GET', path), 404, 'NOT_FOUND');
      assertError(await app.anyone('POST', path, {}), 404, 'NOT_FOUND');
    }
    assert.equal((await fetch(`${app.origin}/API/nothing-here`)).status, 404);
    assert.equal((await app.anyone('GET', '/health')).status, 200);
    const image = ['/_next/image?url=%2Fa.png&w=64&q=75', '/_next/image/', '/_next/%69mage?url=x', '//_next//image?url=x',
      '/_next/./image?url=x', '/_next/static/../image?url=x', '/_next/static/%2e%2e/image?url=x', '/_next\\image?url=x'];
    for (const path of image) assert.equal(await getRaw(app.origin, path), 404, path);
    assert.equal(await getRaw(app.origin, '/%zz'), 400);
    assert.deepEqual(web.seen, []);
  }));

test('our own pages skip the limits, a wrong or missing key does not', () =>
  withWeb(async (app, web) => {
    const withKey = (key) => () => app.anyone('GET', '/venues/filters', undefined, key && { 'X-Internal-Key': key });
    const key = process.env.INTERNAL_KEY;
    assert.deepEqual(tally(await times(310, withKey(key))), { 200: 310 });
    assert.deepEqual(tally(await times(150, withKey(`${key}x`))), { 200: 150 });
    assert.deepEqual(tally(await times(151, withKey(undefined))), { 200: 150, RATE_LIMITED: 1 });
    assertError(await withKey(key.toUpperCase())(), 429, 'RATE_LIMITED');
    assert.equal((await withKey(key)()).status, 200);
    // It gives no other right.
    assertError(await app.anyone('GET', '/admin/venues', undefined, { 'X-Internal-Key': key }), 401, 'UNAUTHENTICATED');

    await fetch(app.origin, { headers: { 'X-Internal-Key': key } });
    assert.equal(web.seen[0].headers['x-internal-key'], undefined);
  }));

test('without a web app no key skips the limits', async () => {
  const app = await startApp({ RATE_LIMIT: 'on' });
  try {
    const answers = await times(301, () => app.anyone('GET', '/auth/me', undefined, { 'X-Internal-Key': 'undefined' }));
    assert.deepEqual(tally(answers), { 200: 300, RATE_LIMITED: 1 });
  } finally {
    await app.close();
  }
});

test('page documents have their own limit beside the API, files of the build do not count', () =>
  withWeb(async (app) => {
    const status = (path) => () => getRaw(app.origin, path);
    assert.deepEqual(new Set(await times(310, status('/_next/static/chunks/a.js'))), new Set([200]));
    assert.deepEqual(new Set(await times(299, status('/venues/1'))), new Set([200]));
    // Such a path can lead to a page, so it counts.
    assert.equal(await status('/_next/static/../../venues/1')(), 200);

    const limited = await fetch(app.origin);
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).code, 'RATE_LIMITED');
    assert.equal(await status('/_next/static/../../venues/1')(), 429);
    assert.equal(await status('/_next/static/chunks/a.js')(), 200);
    assert.equal((await app.anyone('GET', '/health')).status, 200);
    assert.deepEqual(tally(await times(301, () => app.anyone('GET', '/auth/me'))), { 200: 300, RATE_LIMITED: 1 });
  }));

test('the process gives pages the way to the API, keeps the key secret and closes Next.js when it stops', { timeout: 30_000 }, async () => {
  const placeholder = createServer().listen(0, '127.0.0.1');
  await once(placeholder, 'listening');
  const { port } = placeholder.address();
  placeholder.close();

  const main = fileURLToPath(new URL('../src/main.js', import.meta.url));
  const server = spawn(process.execPath, [main], {
    env: { ...testEnv, WEB_DIR: webDir, PORT: String(port), INTERNAL_KEY: 'chosen-outside' },
  });
  let output = '';
  server.stdout.on('data', (data) => (output += data));
  server.stderr.on('data', (data) => (output += data));
  try {
    const get = (path, headers) => fetch(`http://127.0.0.1:${port}${path}`, { headers });
    while (!(await get('/api/health').then((answer) => answer.ok, () => false))) await sleep(50);
    assert.equal(await (await get('/calls-api')).text(), 'api answered 200');
    await get('/api/venues', { 'X-Internal-Key': 'chosen-outside' });
    server.kill('SIGTERM');
    const [, signal] = await once(server, 'exit');
    assert.equal(signal, 'SIGTERM');
    assert.match(output, /web closed/);
    assert.match(output, /"path":"\/calls-api","status":200/);
    assert.doesNotMatch(output, /internal-key|chosen-outside/i);
  } finally {
    server.kill('SIGKILL');
  }
});
