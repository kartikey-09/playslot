import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
  type App, assertError, at, book, courtBody, day, everyDay, makeCourt, type Player, PRICE, resetDatabase, startApp, venueBody,
} from './support.ts';

let app: App;
let admin: Player;
let player: Player;

before(async () => {
  await resetDatabase();
  app = await startApp();
  admin = await app.admin();
  player = await app.player();
});
after(() => app.close());

const slots = async (venueId: string, offset: number) =>
  (await admin.call('GET', `/admin/venues/${venueId}/availability?date=${day(offset)}`)).body.courts[0].slots;

const summary = (list: { startAt: string; status: string }[]) => list.map((slot) => [slot.startAt, slot.status]);

test('every admin route needs an admin', async () => {
  const id = '7d3f0c52-3f0e-4d7a-9a55-0f5f5f1f2a11';
  const guest = await app.guest();
  const routes = [
    ['GET', '/admin/venues'], ['POST', '/admin/venues'], ['GET', `/admin/venues/${id}`], ['PUT', `/admin/venues/${id}`],
    ['POST', `/admin/venues/${id}/courts`], ['PUT', `/admin/courts/${id}`], ['GET', `/admin/venues/${id}/availability`],
    ['PUT', `/admin/courts/${id}/date-hours`], ['POST', '/admin/blocks'], ['DELETE', `/admin/blocks/${id}`], ['GET', '/admin/bookings'],
    ['POST', `/admin/bookings/${id}/cancel`],
  ] as const;
  for (const [method, path] of routes) {
    assertError(await app.anyone(method, path), 401, 'UNAUTHENTICATED');
    assertError(await player.call(method, path), 403, 'FORBIDDEN');
    assertError(await guest.call(method, path), 403, 'FORBIDDEN');
  }
});

test('create and edit a venue', async () => {
  const body = venueBody({ imageUrl: 'https://images.example/a.jpg' });
  const created = await admin.call('POST', '/admin/venues', body);
  assert.equal(created.status, 201);
  const { id } = created.body;
  assert.deepEqual(created.body, { ...body, id, courts: [] });

  const changed = venueBody({ name: 'New name', active: false });
  assert.deepEqual((await admin.call('PUT', `/admin/venues/${id}`, changed)).body, { ...changed, id, courts: [] });
  assert.deepEqual((await admin.call('GET', `/admin/venues/${id}`)).body, { ...changed, id, courts: [] });
  assertError(await admin.call('PUT', '/admin/venues/7d3f0c52-3f0e-4d7a-9a55-0f5f5f1f2a11', changed), 404, 'NOT_FOUND');

  for (const imageUrl of ['http://images.example/a.jpg', 'javascript:alert(1)', '']) {
    assertError(await admin.call('POST', '/admin/venues', venueBody({ imageUrl })), 400, 'VALIDATION');
  }
  assertError(await admin.call('POST', '/admin/venues', venueBody({ active: 'false' })), 400, 'VALIDATION');
});

test('create and edit a court: hours are replaced, names are unique in a venue', async () => {
  const { venueId, courtId } = await makeCourt(admin);
  const hours = [
    { weekday: 1, opens: '06:00', closes: '18:00', pricePaise: 100 },
    { weekday: 1, opens: '18:00', closes: '24:00', pricePaise: 200 },
  ];
  const body = courtBody({ name: 'Court 2', sport: 'PADEL', slotMinutes: 90, active: false, hours });
  assert.deepEqual((await admin.call('PUT', `/admin/courts/${courtId}`, body)).body, { ...body, id: courtId });
  assert.deepEqual((await admin.call('GET', `/admin/venues/${venueId}`)).body.courts, [{ ...body, id: courtId }]);

  assertError(await admin.call('POST', `/admin/venues/${venueId}/courts`, body), 409, 'DUPLICATE_NAME');
  const second = await admin.call('POST', `/admin/venues/${venueId}/courts`, courtBody({ name: 'Court 3' }));
  assertError(await admin.call('PUT', `/admin/courts/${second.body.id}`, courtBody({ name: 'Court 2' })), 409, 'DUPLICATE_NAME');
});

test('overlapping, short or malformed hours are refused and leave the old hours alone', async () => {
  const { venueId, courtId } = await makeCourt(admin);
  const window = (opens: string, closes: string, weekday = 1) => ({ weekday, opens, closes, pricePaise: 100 });
  const refused = [
    [window('06:00', '12:00'), window('11:30', '14:00')],
    [window('10:00', '11:00'), window('06:00', '22:00')],
    [window('10:00', '10:30')],
    [window('12:00', '06:00')],
    [window('06:15', '12:00')],
    [window('06:00', '24:30')],
    [{ ...window('06:00', '12:00'), pricePaise: 0 }],
    [{ ...window('06:00', '12:00'), pricePaise: 3_000_000_000 }],
  ];
  for (const hours of refused) {
    const answer = await admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ hours }));
    assertError(answer, 400, 'VALIDATION');
    assert.match(Object.keys(answer.body.fields)[0]!, /^hours\.\d/);
  }
  for (const hours of [[[]], [[window('06:00', '12:00')]], [null], [1], {}, null]) {
    assertError(await admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ hours })), 400, 'VALIDATION');
  }
  const court = (await admin.call('GET', `/admin/venues/${venueId}`)).body.courts[0];
  assert.deepEqual(court.hours, everyDay('00:00', '24:00', PRICE));

  const otherDay = [window('06:00', '12:00', 1), window('06:00', '12:00', 2)];
  assert.equal((await admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ hours: otherDay }))).status, 200);
});

test('an hours edit keeps the old booking and marks every new slot it overlaps as booked', async () => {
  const { venueId, courtId } = await makeCourt(admin);
  const booking = (await book(player, courtId, at(1, 10))).body;
  // 90-minute slots from 08:00: 09:30-11:00 overlaps the 10:00-11:00 booking.
  await admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ slotMinutes: 90, hours: everyDay('08:00', '12:30', PRICE) }));
  assert.deepEqual(summary(await slots(venueId, 1)), [[at(1, 8), 'AVAILABLE'], [at(1, 9.5), 'BOOKED'], [at(1, 11), 'AVAILABLE']]);

  await admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ slotMinutes: 30, hours: everyDay('09:30', '11:30', PRICE) }));
  assert.deepEqual((await slots(venueId, 1)).map((slot: { status: string }) => slot.status), ['AVAILABLE', 'BOOKED', 'BOOKED', 'AVAILABLE']);
  assertError(await book(player, courtId, at(1, 10.5)), 409, 'SLOT_TAKEN');
  assert.deepEqual((await player.call('GET', `/bookings/${booking.id}`)).body, booking);
});

test('a block shows its reason to the admin only, stops bookings, and frees the time when removed', async () => {
  const { venueId, courtId } = await makeCourt(admin);
  const body = { courtId, startAt: at(1, 22), endAt: at(1, 24), reason: 'Repair' };
  const block = await admin.call('POST', '/admin/blocks', body);
  assert.equal(block.status, 201);
  assert.deepEqual(block.body, { ...body, id: block.body.id });

  const [last] = (await slots(venueId, 1)).slice(-1);
  assert.equal(last.status, 'BLOCKED');
  assert.deepEqual(last.reservation, {
    id: block.body.id, kind: 'BLOCK', startAt: at(1, 22), endAt: at(1, 24), code: null, contactName: null,
    contactPhone: null, reason: 'Repair',
  });
  const open = await app.anyone('GET', `/venues/${venueId}/availability?date=${day(1)}`);
  assert.deepEqual(open.body.courts[0].slots.at(-1), { startAt: at(1, 23), endAt: at(1, 24), pricePaise: PRICE, status: 'BLOCKED' });
  assertError(await book(player, courtId, at(1, 23)), 409, 'SLOT_TAKEN');

  assert.equal((await admin.call('DELETE', `/admin/blocks/${block.body.id}`)).status, 204);
  assertError(await admin.call('DELETE', `/admin/blocks/${block.body.id}`), 404, 'NOT_FOUND');
  assert.equal((await book(player, courtId, at(1, 23))).status, 201);
});

test('a block cannot cover a booking, and deleting a block cannot remove a booking', async () => {
  const { courtId } = await makeCourt(admin);
  const booking = (await book(player, courtId, at(1, 10))).body;
  const body = { courtId, startAt: at(1, 9), endAt: at(1, 12), reason: 'Repair' };
  assertError(await admin.call('POST', '/admin/blocks', body), 409, 'SLOT_TAKEN');
  assertError(await admin.call('DELETE', `/admin/blocks/${booking.id}`), 404, 'NOT_FOUND');
  assert.equal((await admin.call('POST', `/admin/bookings/${booking.id}/cancel`)).body.userEmail, player.email);
  assert.equal((await admin.call('POST', '/admin/blocks', body)).status, 201);
});

test('a block must be whole quarter hours on one day of the window, and not over', async () => {
  const { courtId } = await makeCourt(admin);
  const refused = [
    [at(1, 9.1), at(1, 10)], [at(1, 9), at(1, 9.9)], [at(1, 10), at(1, 9)], [at(1, 9), at(1, 9)],
    [at(1, 23), at(2, 1)], [at(-1, 9), at(-1, 10)], [at(90, 9), at(90, 10)],
  ];
  for (const [startAt, endAt] of refused) {
    assertError(await admin.call('POST', '/admin/blocks', { courtId, startAt, endAt, reason: 'Repair' }), 400, 'VALIDATION');
  }
  assert.equal((await admin.call('POST', '/admin/blocks', { courtId, startAt: at(89, 9), endAt: at(89, 10), reason: 'Repair' })).status, 201);
  // A running slot can be blocked: from the start of today until 24:00.
  const today = { courtId, startAt: at(0, 0), endAt: at(0, 24), reason: 'Rain' };
  assert.equal((await admin.call('POST', '/admin/blocks', today)).status, 201);
});

test('bookings can be found by venue, status and text, newest start first', async () => {
  const { venueId, courtId } = await makeCourt(admin);
  const guest = await app.player();
  const first = (await book(guest, courtId, at(1, 9), { contactName: 'Under_score' })).body;
  const second = (await book(guest, courtId, at(2, 9))).body;
  await guest.call('POST', `/bookings/${second.id}/cancel`);
  const find = async (query: string) =>
    (await admin.call('GET', `/admin/bookings?venueId=${venueId}&${query}`)).body.items.map((b: { id: string }) => b.id);
  assert.deepEqual(await find(''), [second.id, first.id]);
  assert.deepEqual(await find('status=CANCELLED'), [second.id]);
  assert.deepEqual(await find(`q=${first.code.toLowerCase()}`), [first.id]);
  assert.deepEqual(await find(`q=${guest.email}`), [second.id, first.id]);
  assert.deepEqual(await find('q=_'), [first.id], 'wildcards are plain text');
  for (const phone of ['98765 43210', '098765 43210', '+91 98765-43210', '9876 54']) {
    assert.deepEqual(await find(`q=${encodeURIComponent(phone)}`), [second.id, first.id], phone);
  }
  assert.deepEqual(await find(`q=${encodeURIComponent('- -')}`), [], 'no digits is not an empty search');
  assert.deepEqual(await find('pageSize=1&page=2'), [first.id]);
});
