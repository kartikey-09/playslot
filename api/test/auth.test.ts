import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ADMIN, type App, assertError, cookieOf, resetDatabase, startApp } from './support.ts';

let app: App;
const asha = { name: ' Asha ', email: 'Asha@Test.Example', phone: '098765 43210', password: 'long-enough' };

before(async () => {
  await resetDatabase();
  app = await startApp();
});
after(() => app.close());

test('register, me, logout, login', async () => {
  const registered = await app.anyone('POST', '/auth/register', asha);
  assert.equal(registered.status, 201);
  const { id, ...user } = registered.body.user;
  assert.deepEqual(user, { name: 'Asha', email: 'asha@test.example', phone: '+919876543210', role: 'USER' });
  assert.match(registered.headers.getSetCookie()[0]!, /HttpOnly; SameSite=Lax/);

  const cookie = cookieOf(registered);
  const signedIn = app.as(cookie);
  assert.equal((await signedIn('GET', '/auth/me')).body.user.id, id);
  assert.equal((await signedIn('POST', '/auth/logout')).status, 204);
  // The old cookie must be dead on the server, not only removed from the browser.
  assert.equal((await signedIn('GET', '/auth/me')).body.user, null);
  assertError(await signedIn('GET', '/bookings'), 401, 'UNAUTHENTICATED');

  const login = await app.anyone('POST', '/auth/login', { email: 'ASHA@test.example ', password: asha.password });
  assert.deepEqual([login.status, login.body.user.id], [200, id]);
});

test('an email is used once, whatever its case', async () => {
  await app.anyone('POST', '/auth/register', { ...asha, email: 'twice@test.example' });
  assertError(await app.anyone('POST', '/auth/register', { ...asha, email: 'TWICE@test.example' }), 409, 'EMAIL_TAKEN');
});

test('an unknown email and a wrong password give the same answer', async () => {
  const wrong = await app.anyone('POST', '/auth/login', { email: ADMIN.email, password: 'wrong-password' });
  const unknown = await app.anyone('POST', '/auth/login', { email: 'nobody@test.example', password: 'wrong-password' });
  assertError(wrong, 401, 'BAD_CREDENTIALS');
  assert.deepEqual(unknown.body, wrong.body);
});

test('register reports every wrong field, and nobody can make themselves an admin', async () => {
  const answer = await app.anyone('POST', '/auth/register', { name: 'A', email: 'x', phone: '5876543210', password: 'short' });
  assertError(answer, 400, 'VALIDATION');
  assert.deepEqual(Object.keys(answer.body.fields).sort(), ['email', 'name', 'password', 'phone']);
  const sneaky = await app.anyone('POST', '/auth/register', { ...asha, email: 'sneaky@test.example', role: 'ADMIN' });
  assert.equal(sneaky.body.user.role, 'USER');
});

test('only JSON can sign in, because another site can send a form for its visitor', async () => {
  const form = new URLSearchParams(ADMIN).toString();
  const json = JSON.stringify(ADMIN);
  for (const [type, body] of [['application/x-www-form-urlencoded', form], ['text/plain', json]] as const) {
    const answer = await app.anyone('POST', '/auth/login', body, { 'Content-Type': type });
    assertError(answer, 400, 'VALIDATION');
    assert.deepEqual(answer.headers.getSetCookie(), []);
  }
});

test('an expired session does not work and is removed at the next login', async () => {
  const player = await app.player();
  await app.sql(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [player.id]);
  assertError(await player.call('GET', '/bookings'), 401, 'UNAUTHENTICATED');
  await app.admin();
  assert.deepEqual(await app.sql('SELECT 1 FROM sessions WHERE user_id = $1', [player.id]), []);
});
