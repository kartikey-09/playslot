import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ADMIN, type Answer, type App, assertError, at, book, cookieOf, makeCourt, type Player, resetDatabase, startApp, tally } from './support.ts';

let app: App;
let admin: Player;

before(async () => {
  await resetDatabase();
  app = await startApp();
  admin = await app.admin();
});
after(() => app.close());

const PASSWORD = 'long-enough'; // what app.player() registers with
const account = (email: string) => ({ name: 'Asha', email, phone: '9876543210', password: PASSWORD });
const login = (player: Player) => ({ email: player.email, password: PASSWORD });

const bookingIds = async (cookie: string, scope = 'upcoming') =>
  (await app.as(cookie)('GET', `/bookings?scope=${scope}`)).body.items.map((item: { id: string }) => item.id);

async function assertDead(cookie: string) {
  assert.equal((await app.as(cookie)('GET', '/auth/me')).body.user, null);
  assertError(await app.as(cookie)('GET', '/bookings'), 401, 'UNAUTHENTICATED');
}

test('a guest books, sees and cancels their own booking, and nobody else can', async () => {
  const guest = await app.guest();
  const stranger = await app.guest({ email: guest.email });
  const { courtId } = await makeCourt(admin);
  const { status, body } = await book(guest, courtId, at(1, 9));
  assert.equal(status, 201);
  assertError(await stranger.call('GET', `/bookings/${body.id}`), 404, 'NOT_FOUND');
  assertError(await stranger.call('POST', `/bookings/${body.id}/cancel`), 404, 'NOT_FOUND');
  assert.deepEqual(await bookingIds(guest.cookie), [body.id]);
  assert.deepEqual(await bookingIds(stranger.cookie), []);
  assert.equal((await guest.call('POST', `/bookings/${body.id}/cancel`)).body.status, 'CANCELLED');
});

test('each booking keeps the email it was made with, also after the guest signs in', async () => {
  const guest = await app.guest({ email: 'first@test.example' });
  const { venueId, courtId } = await makeCourt(admin);
  await book(guest, courtId, at(1, 9));
  await guest.call('POST', '/auth/guest', { name: 'Asha', email: 'second@test.example', phone: '9876543210' });
  await book(guest, courtId, at(1, 10));
  const emails = async (query = '') =>
    (await admin.call('GET', `/admin/bookings?venueId=${venueId}${query}`)).body.items.map((item: { userEmail: string }) => item.userEmail);
  assert.deepEqual(await emails(), ['second@test.example', 'first@test.example']);
  assert.deepEqual(await emails('&q=first@test'), ['first@test.example']);

  await guest.call('POST', '/auth/login', login(await app.player()));
  assert.deepEqual(await emails(), ['second@test.example', 'first@test.example']);
});

test('the limit of 10 holds for a guest under parallel requests', async () => {
  const guest = await app.guest();
  const { courtId } = await makeCourt(admin);
  for (let hour = 0; hour < 9; hour++) assert.equal((await book(guest, courtId, at(1, hour))).status, 201);
  const answers = await Promise.all(Array.from({ length: 6 }, (_, index) => book(guest, courtId, at(1, 9 + index))));
  assert.deepEqual(tally(answers), { 201: 1, BOOKING_LIMIT: 5 });
});

test('a guest session lasts 180 days, and continuing as a guest again updates the same guest and renews the session', async () => {
  const first = await app.anyone('POST', '/auth/guest', { name: 'Asha', email: 'A@Test.Example', phone: '098765 43210' });
  assert.equal(first.status, 200);
  assert.match(first.headers.getSetCookie()[0]!, /Max-Age=15552000;.*HttpOnly; SameSite=Lax/);
  const { id, ...user } = first.body.user;
  assert.deepEqual(user, { name: 'Asha', email: 'a@test.example', phone: '+919876543210', role: 'GUEST' });

  const guest = app.as(cookieOf(first));
  await app.sql(`UPDATE sessions SET expires_at = now() + interval '1 day' WHERE user_id = $1`, [id]);
  const again = await guest('POST', '/auth/guest', { name: 'Asha V', email: 'b@test.example', phone: '9876543211' });
  assert.deepEqual(again.body.user, { id, name: 'Asha V', email: 'b@test.example', phone: '+919876543211', role: 'GUEST' });
  assert.deepEqual((await guest('GET', '/auth/me')).body, again.body);
  assert.equal(cookieOf(again), cookieOf(first));
  assert.match(again.headers.getSetCookie()[0]!, /Max-Age=15552000;/);
  const [session] = await app.sql(`SELECT expires_at > now() + interval '179 days' AS renewed FROM sessions WHERE user_id = $1`, [id]);
  assert.equal(session.renewed, true);

  const invalid = await app.anyone('POST', '/auth/guest', { name: 'A', email: 'x', phone: '1' });
  assert.deepEqual(Object.keys(invalid.body.fields).sort(), ['email', 'name', 'phone']);
});

test('a signed-in player or admin cannot become a guest', async () => {
  const body = { name: 'Asha', email: 'a@test.example', phone: '9876543210' };
  for (const user of [await app.player(), admin]) {
    assertError(await user.call('POST', '/auth/guest', body), 403, 'FORBIDDEN');
    assert.notEqual((await user.call('GET', '/auth/me')).body.user.name, 'Asha');
  }
});

test('the email of a guest is free: anyone can register it, and it never logs in', async () => {
  const guest = await app.guest();
  assertError(await app.anyone('POST', '/auth/login', login(guest)), 401, 'BAD_CREDENTIALS');
  const { courtId } = await makeCourt(admin);
  const { body } = await book(guest, courtId, at(1, 9));

  const other = await app.anyone('POST', '/auth/register', account(guest.email));
  assert.equal(other.status, 201);
  assert.notEqual(other.body.user.id, guest.id);
  assert.deepEqual(await bookingIds(cookieOf(other)), []);
  assert.deepEqual(await bookingIds(guest.cookie), [body.id]);
  assert.equal((await app.anyone('POST', '/auth/login', login(guest))).body.user.id, other.body.user.id);

  // Now the address belongs to an account. The guest cannot take it, and loses nothing by trying.
  assertError(await guest.call('POST', '/auth/register', account(guest.email)), 409, 'EMAIL_TAKEN');
  assert.deepEqual(await bookingIds(guest.cookie), [body.id]);
});

test('registering turns the guest into the account and ends the guest session', async () => {
  const guest = await app.guest();
  const { courtId } = await makeCourt(admin);
  const { body } = await book(guest, courtId, at(1, 9));
  const registered = await guest.call('POST', '/auth/register', account(guest.email));
  assert.equal(registered.status, 201);
  assert.deepEqual([registered.body.user.id, registered.body.user.role], [guest.id, 'USER']);
  assert.deepEqual(await bookingIds(cookieOf(registered)), [body.id]);
  await assertDead(guest.cookie);
  assert.deepEqual(await bookingIds(cookieOf(await app.anyone('POST', '/auth/login', login(guest)))), [body.id]);
});

test('signing in moves every booking of the guest and removes the guest', async () => {
  const player = await app.player();
  const guest = await app.guest();
  const { courtId } = await makeCourt(admin);
  const key = randomUUID();
  const own = (await book(player, courtId, at(1, 8), {}, key)).body;
  const kept = (await book(guest, courtId, at(1, 9), {}, key)).body;
  const retryKey = randomUUID();
  const second = (await book(guest, courtId, at(1, 10), {}, retryKey)).body;
  const cancelled = (await book(guest, courtId, at(1, 11))).body;
  await guest.call('POST', `/bookings/${cancelled.id}/cancel`);

  const signedIn = await guest.call('POST', '/auth/login', login(player));
  assert.deepEqual([signedIn.status, signedIn.body.user.id], [200, player.id]);
  const cookie = cookieOf(signedIn);
  assert.deepEqual(await bookingIds(cookie), [own.id, kept.id, second.id]);
  assert.deepEqual(await bookingIds(cookie, 'cancelled'), [cancelled.id]);
  assert.deepEqual(await app.sql('SELECT 1 FROM users WHERE id = $1', [guest.id]), []);
  await assertDead(guest.cookie);
  // A retry that started before the sign-in still finds its booking.
  assert.equal((await book({ ...player, call: app.as(cookie) }, courtId, at(1, 10), {}, retryKey)).body.id, second.id);
});

test('an admin who signs in from a guest session gets the bookings, and the guest cookie gets no rights', async () => {
  const guest = await app.guest();
  const { courtId } = await makeCourt(admin);
  const { body } = await book(guest, courtId, at(1, 9));
  const signedIn = await guest.call('POST', '/auth/login', ADMIN);
  const cookie = cookieOf(signedIn);
  assert.equal(signedIn.body.user.role, 'ADMIN');
  assert.ok((await bookingIds(cookie)).includes(body.id));
  assert.equal((await app.as(cookie)('GET', '/admin/venues')).status, 200);
  await assertDead(guest.cookie);
  assertError(await guest.call('GET', '/admin/venues'), 401, 'UNAUTHENTICATED');
});

test('a wrong password leaves the guest as it was', async () => {
  const guest = await app.guest();
  const player = await app.player();
  assertError(await guest.call('POST', '/auth/login', { email: player.email, password: 'wrong-password' }), 401, 'BAD_CREDENTIALS');
  assert.equal((await guest.call('GET', '/auth/me')).body.user.id, guest.id);
});

test('an expired guest session counts as signed out', async () => {
  const guest = await app.guest();
  await app.sql(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [guest.id]);
  await assertDead(guest.cookie);
  assert.notEqual((await guest.call('POST', '/auth/guest', { name: 'New', email: guest.email, phone: '9876543210' })).body.user.id, guest.id);
  assert.notEqual((await guest.call('POST', '/auth/register', account(guest.email))).body.user.id, guest.id);
  assert.deepEqual(await app.sql('SELECT role FROM users WHERE id = $1', [guest.id]), [{ role: 'GUEST' }]);
});

const becomeAccount = {
  register: async (guest: Player) => guest.call('POST', '/auth/register', account(guest.email)),
  login: async (guest: Player, player: Player) => guest.call('POST', '/auth/login', login(player)),
};

for (const [name, signIn] of Object.entries(becomeAccount)) {
  test(`${name} while a booking is in progress: the booking ends up in the account`, async () => {
    const guest = await app.guest();
    const player = await app.player();
    const { courtId } = await makeCourt(admin);
    let answers: [Answer, Answer];
    let pending: Promise<[Answer, Answer]>;
    await app.locked('SELECT 1 FROM courts WHERE id = $1 FOR UPDATE', [courtId], async () => {
      const booking = book(guest, courtId, at(1, 9)); // holds the guest, waits for the court
      await app.waiting(1);
      pending = Promise.all([booking, signIn(guest, player)]); // the sign-in waits for the guest
      await app.waiting(2);
    });
    answers = await pending!;
    assert.deepEqual([answers[0].status, answers[1].status < 300], [201, true], JSON.stringify(answers.map((a) => a.body)));
    assert.deepEqual(await bookingIds(cookieOf(answers[1])), [answers[0].body.id]);
    await assertDead(guest.cookie);
  });
}

test('a booking or cancel that arrives while a login is moving the guest is refused and changes nothing', async () => {
  const guest = await app.guest();
  const player = await app.player();
  const { courtId } = await makeCourt(admin);
  const earlier = (await book(guest, courtId, at(1, 8))).body;
  let pending: Promise<[Answer, Answer, Answer]>;
  await app.locked('SELECT 1 FROM reservations WHERE id = $1 FOR UPDATE', [earlier.id], async () => {
    const signedIn = guest.call('POST', '/auth/login', login(player)); // holds the guest, waits for the reservation
    await app.waiting(1);
    pending = Promise.all([signedIn, book(guest, courtId, at(1, 9)), guest.call('POST', `/bookings/${earlier.id}/cancel`)]);
    await app.waiting(3);
  });
  const [signedIn, booked, cancelled] = await pending!;
  assertError(booked, 401, 'UNAUTHENTICATED');
  assertError(cancelled, 401, 'UNAUTHENTICATED');
  assert.deepEqual(await bookingIds(cookieOf(signedIn)), [earlier.id]);
  assert.deepEqual(await app.sql('SELECT created_by, status FROM reservations WHERE court_id = $1', [courtId]), [
    { created_by: player.id, status: 'CONFIRMED' },
  ]);
});

test('one guest signs in twice at once: both work and the bookings are in one account', async () => {
  const guest = await app.guest();
  const player = await app.player();
  const { courtId } = await makeCourt(admin);
  const { body } = await book(guest, courtId, at(1, 9));
  const answers = await Promise.all([1, 2].map(() => guest.call('POST', '/auth/login', login(player))));
  assert.deepEqual(tally(answers), { 200: 2 });
  assert.deepEqual(await bookingIds(cookieOf(answers[1]!)), [body.id]);
});
