import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import {
  type App, assertError, at, book, courtBody, day, everyDay, makeCourt, type Player, PRICE, resetDatabase, startApp, tally,
} from './support.ts';

let app: App;
let admin: Player;
let player: Player;

before(async () => {
  await resetDatabase();
  app = await startApp();
  admin = await app.admin();
});
after(() => app.close());

const slotAt = async (venueId: string, offset: number, startAt: string) => {
  const { body } = await app.anyone('GET', `/venues/${venueId}/availability?date=${day(offset)}`);
  return body.courts[0]?.slots.find((slot: { startAt: string }) => slot.startAt === startAt);
};

const confirmed = async (courtId: string) =>
  (await app.sql(`SELECT id FROM reservations WHERE court_id = $1 AND status = 'CONFIRMED'`, [courtId])).length;

test('25 players book one slot at once: one gets it', async () => {
  const { courtId } = await makeCourt(admin);
  const players = await Promise.all(Array.from({ length: 25 }, () => app.player()));
  const answers = await Promise.all(players.map((each) => book(each, courtId, at(1, 10))));
  assert.deepEqual(tally(answers), { 201: 1, SLOT_TAKEN: 24 });
  assert.equal(await confirmed(courtId), 1);
});

test('a booking and a block race: one stays', async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin);
  for (let hour = 0; hour < 8; hour++) {
    const block = { courtId, startAt: at(1, hour), endAt: at(1, hour + 1), reason: 'Repair' };
    const answers = await Promise.all([book(player, courtId, at(1, hour)), admin.call('POST', '/admin/blocks', block)]);
    assert.deepEqual(tally(answers), { 201: 1, SLOT_TAKEN: 1 });
  }
  assert.equal(await confirmed(courtId), 8);
});

test('the same Idempotency-Key at once gives one booking, for everyone who asked', async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin);
  const key = randomUUID();
  const answers = await Promise.all(Array.from({ length: 8 }, () => book(player, courtId, at(1, 9), {}, key)));
  assert.deepEqual(tally(answers), { 201: 8 });
  assert.equal(new Set(answers.map((answer) => answer.body.id)).size, 1);
  assert.equal(await confirmed(courtId), 1);
});

test('an Idempotency-Key cannot be reused for another slot, and is required', async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin);
  const other = await makeCourt(admin);
  const key = randomUUID();
  assert.equal((await book(player, courtId, at(1, 9), {}, key)).status, 201);
  assertError(await book(player, courtId, at(1, 10), {}, key), 400, 'VALIDATION');
  assertError(await book(player, other.courtId, at(1, 9), {}, key), 400, 'VALIDATION');
  assertError(await book(player, courtId, at(1, 11), {}, 'not-a-uuid'), 400, 'VALIDATION');
  // The key belongs to the player: someone else may send the same one.
  assert.equal((await book(await app.player(), courtId, at(1, 12), {}, key)).status, 201);
});

test('a player can have 10 upcoming bookings, also under parallel requests', async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin);
  const booked = [];
  for (let hour = 0; hour < 9; hour++) booked.push(await book(player, courtId, at(1, hour)));
  assert.deepEqual(tally(booked), { 201: 9 });
  const answers = await Promise.all(Array.from({ length: 8 }, (_, index) => book(player, courtId, at(1, 9 + index))));
  assert.deepEqual(tally(answers), { 201: 1, BOOKING_LIMIT: 7 });

  assert.equal((await player.call('POST', `/bookings/${booked[0]!.body.id}/cancel`)).status, 200);
  assert.equal((await book(player, courtId, at(1, 20))).status, 201);
});

test('the blocks an admin made do not count towards the limit or show up as bookings', async () => {
  const { courtId } = await makeCourt(admin);
  for (let hour = 0; hour < 10; hour++) {
    await admin.call('POST', '/admin/blocks', { courtId, startAt: at(2, hour), endAt: at(2, hour + 1), reason: 'Event' });
  }
  const booked = await book(admin, courtId, at(2, 12));
  assert.equal(booked.status, 201);
  const own = await admin.call('GET', '/bookings?scope=upcoming');
  assert.deepEqual(own.body.items.map((item: { id: string }) => item.id), [booked.body.id]);
});

test('a booking has the shape of the contract', async () => {
  player = await app.player();
  const { courtId, venueId } = await makeCourt(admin);
  const { body } = await book(player, courtId, at(1, 9));
  const { id, code, createdAt, venue, ...rest } = body;
  assert.match(code, /^PS-[2-9A-HJ-NP-Z]{8}$/);
  assert.match(createdAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  assert.deepEqual(Object.keys(venue).sort(), ['active', 'address', 'area', 'city', 'id', 'name']);
  assert.equal(venue.id, venueId);
  assert.deepEqual(rest, {
    status: 'CONFIRMED', startAt: at(1, 9), endAt: at(1, 10), pricePaise: PRICE, contactName: 'Asha',
    contactPhone: '+919876543210', cancelledAt: null, canCancel: true,
    court: { id: courtId, name: 'Court 1', sport: 'BADMINTON' },
  });
  assert.deepEqual((await player.call('GET', `/bookings/${id}`)).body, body);
});

test('cancel frees the slot and moves the booking to the cancelled list', async () => {
  player = await app.player();
  const { courtId, venueId } = await makeCourt(admin);
  const { body } = await book(player, courtId, at(1, 9));
  assert.equal((await slotAt(venueId, 1, at(1, 9))).status, 'BOOKED');

  const cancelled = await player.call('POST', `/bookings/${body.id}/cancel`);
  assert.equal(cancelled.status, 200);
  assert.deepEqual([cancelled.body.status, cancelled.body.canCancel], ['CANCELLED', false]);
  assert.notEqual(cancelled.body.cancelledAt, null);
  assertError(await player.call('POST', `/bookings/${body.id}/cancel`), 409, 'NOT_CANCELLABLE');

  assert.equal((await slotAt(venueId, 1, at(1, 9))).status, 'AVAILABLE');
  assert.equal((await book(await app.player(), courtId, at(1, 9))).status, 201);
  assert.equal((await player.call('GET', '/bookings?scope=upcoming')).body.total, 0);
  assert.equal((await player.call('GET', '/bookings?scope=cancelled')).body.items[0].id, body.id);
});

test('a started booking cannot be cancelled by the player or an admin, and stays in upcoming until it ends', async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin);
  const { body } = await book(player, courtId, at(1, 9));
  await app.sql(`UPDATE reservations SET start_at = now() - interval '1 minute', end_at = now() + interval '1 hour' WHERE id = $1`, [body.id]);
  assertError(await player.call('POST', `/bookings/${body.id}/cancel`), 409, 'NOT_CANCELLABLE');
  assertError(await admin.call('POST', `/admin/bookings/${body.id}/cancel`), 409, 'NOT_CANCELLABLE');
  const upcoming = await player.call('GET', '/bookings?scope=upcoming');
  assert.deepEqual([upcoming.body.total, upcoming.body.items[0].canCancel], [1, false]);

  await app.sql(`UPDATE reservations SET end_at = now() WHERE id = $1`, [body.id]);
  assert.equal((await player.call('GET', '/bookings?scope=upcoming')).body.total, 0);
  assert.equal((await player.call('GET', '/bookings?scope=past')).body.total, 1);
});

test("another player's booking is not found, for reading and cancelling", async () => {
  player = await app.player();
  const stranger = await app.player();
  const { courtId } = await makeCourt(admin);
  const { body } = await book(player, courtId, at(1, 9));
  assertError(await stranger.call('GET', `/bookings/${body.id}`), 404, 'NOT_FOUND');
  assertError(await stranger.call('POST', `/bookings/${body.id}/cancel`), 404, 'NOT_FOUND');
  assert.equal((await stranger.call('GET', '/bookings')).body.total, 0);
  assert.equal((await player.call('GET', `/bookings/${body.id}`)).body.status, 'CONFIRMED');
});

test('only real slots inside the 90 days can be booked', async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin, { hours: everyDay('06:00', '22:30', PRICE) });
  const offGrid = new Date(Date.parse(at(1, 9)) + 30 * 60_000).toISOString();
  for (const startAt of [offGrid, at(1, 5), at(1, 22), at(-1, 9), at(90, 9), '0000-01-01T00:00:00+14:00', '9999-12-31T23:59:00-12:00']) {
    assertError(await book(player, courtId, startAt), 400, 'INVALID_SLOT');
  }
  assert.equal((await book(player, courtId, at(89, 9))).status, 201);
  for (const startAt of ['tomorrow', '2026-02-30T04:30:00Z', '2027-01-01T09:00:00']) {
    assertError(await book(player, courtId, startAt), 400, 'VALIDATION');
  }
});

test("today's slots that already started cannot be booked", async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin);
  assertError(await book(player, courtId, at(0, 0)), 400, 'INVALID_SLOT');
});

test('losing the database connection in the middle of a booking fails that request only', async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin);
  await app.locked('SELECT 1 FROM courts WHERE id = $1 FOR UPDATE', [courtId], async () => {
    const pending = book(player, courtId, at(1, 9));
    let killed: unknown[] = [];
    while (killed.length === 0) {
      killed = await app.sql(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
                              WHERE datname = current_database() AND wait_event_type = 'Lock'`);
    }
    assertError(await pending, 500, 'INTERNAL');
  });
  assert.equal((await book(player, courtId, at(1, 9))).status, 201);
});

test('an inactive court or venue cannot be booked, and old bookings stay', async () => {
  player = await app.player();
  const { courtId, venueId } = await makeCourt(admin);
  const old = await book(player, courtId, at(1, 9));
  await admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ active: false }));
  assertError(await book(player, courtId, at(1, 10)), 404, 'NOT_FOUND');

  await admin.call('PUT', `/admin/courts/${courtId}`, courtBody());
  const venue = (await admin.call('GET', `/admin/venues/${venueId}`)).body;
  await admin.call('PUT', `/admin/venues/${venueId}`, { ...venue, active: false });
  assertError(await book(player, courtId, at(1, 10)), 404, 'NOT_FOUND');
  assertError(await app.anyone('GET', `/venues/${venueId}`), 404, 'NOT_FOUND');
  assertError(await app.anyone('GET', `/venues/${venueId}/availability?date=${day(1)}`), 404, 'NOT_FOUND');
  assert.equal((await player.call('GET', `/bookings/${old.body.id}`)).body.status, 'CONFIRMED');
});

test('a booking says whether the page of its venue still works', async () => {
  player = await app.player();
  const { courtId, venueId } = await makeCourt(admin);
  const { id } = (await book(player, courtId, at(1, 9))).body;
  const check = async (active: boolean) => {
    assert.equal((await app.anyone('GET', `/venues/${venueId}`)).status, active ? 200 : 404);
    assert.equal((await player.call('GET', `/bookings/${id}`)).body.venue.active, active);
    const listed = await admin.call('GET', `/admin/bookings?venueId=${venueId}`);
    assert.equal(listed.body.items[0].venue.active, active);
  };
  await check(true);
  // The page of an active venue without active courts still opens, with an empty list of courts.
  await admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ active: false }));
  await check(true);
  const venue = (await admin.call('GET', `/admin/venues/${venueId}`)).body;
  await admin.call('PUT', `/admin/venues/${venueId}`, { ...venue, active: false });
  await check(false);
});

test('a changed price is refused, and an old booking keeps its price', async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin);
  const old = await book(player, courtId, at(1, 9));
  await admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ hours: everyDay('00:00', '24:00', PRICE + 100) }));
  assertError(await book(player, courtId, at(1, 10)), 409, 'PRICE_CHANGED');
  assert.equal((await book(player, courtId, at(1, 10), { expectedPricePaise: PRICE + 100 })).body.pricePaise, PRICE + 100);
  assert.equal((await player.call('GET', `/bookings/${old.body.id}`)).body.pricePaise, PRICE);
});

test('a slot before 05:30 belongs to its India date, although UTC is still on the day before', async () => {
  player = await app.player();
  const { courtId, venueId } = await makeCourt(admin);
  const startAt = at(2, 2);
  assert.equal(startAt.slice(0, 10), day(1));
  const { body } = await book(player, courtId, startAt);
  assert.equal((await slotAt(venueId, 2, startAt)).status, 'BOOKED');
  assert.equal(await slotAt(venueId, 1, startAt), undefined);
  const found = async (offset: number) =>
    (await admin.call('GET', `/admin/bookings?venueId=${venueId}&date=${day(offset)}`)).body.items.map((b: { id: string }) => b.id);
  assert.deepEqual([await found(1), await found(2)], [[], [body.id]]);
});

test('booking needs a signed-in player and valid contact details', async () => {
  player = await app.player();
  const { courtId } = await makeCourt(admin);
  assertError(await app.anyone('POST', '/bookings', {}), 401, 'UNAUTHENTICATED');
  const answer = await book(player, courtId, at(1, 9), { contactName: ' A ', contactPhone: '12345', expectedPricePaise: '500' });
  assertError(answer, 400, 'VALIDATION');
  assert.deepEqual(Object.keys(answer.body.fields).sort(), ['contactName', 'contactPhone', 'expectedPricePaise']);
});
