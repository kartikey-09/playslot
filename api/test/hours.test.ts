import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { weekdayOf } from '../dist/common/time.js';
import {
  type Answer, type App, assertError, at, book, courtBody, day, everyDay, makeCourt, type Player, PRICE, resetDatabase, startApp,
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

const setHours = (courtId: string, from: number, to: number, hours: unknown) =>
  admin.call('PUT', `/admin/courts/${courtId}/date-hours`, { fromDate: day(from), toDate: day(to), hours });

const adminDay = async (venueId: string, offset: number) =>
  (await admin.call('GET', `/admin/venues/${venueId}/availability?date=${day(offset)}`)).body.courts[0];

const starts = async (venueId: string, offset: number) => {
  const { body } = await app.anyone('GET', `/venues/${venueId}/availability?date=${day(offset)}`);
  return body.courts[0].slots.map((slot: { startAt: string }) => slot.startAt);
};

const special = (opens: string, closes: string, pricePaise = PRICE * 2) => ({ opens, closes, pricePaise });

test('special hours replace the weekly hours on their dates only, for players, admins and bookings', async () => {
  player = await app.player();
  const weekly = everyDay('08:00', '10:00', PRICE);
  const { venueId, courtId } = await makeCourt(admin, { hours: weekly });
  const old = (await book(player, courtId, at(3, 8))).body;
  const hours = [special('09:00', '10:00'), special('20:00', '22:00', PRICE * 3)];
  assert.equal((await setHours(courtId, 3, 4, [hours[1], hours[0]])).status, 204);

  const usual = (offset: number) => [at(offset, 8), at(offset, 9)];
  assert.deepEqual(await starts(venueId, 2), usual(2));
  assert.deepEqual(await starts(venueId, 3), [at(3, 9), at(3, 20), at(3, 21)]);
  assert.deepEqual(await starts(venueId, 4), [at(4, 9), at(4, 20), at(4, 21)]);
  assert.deepEqual(await starts(venueId, 5), usual(5));

  const [specialDay, usualDay] = [await adminDay(venueId, 3), await adminDay(venueId, 5)];
  assert.deepEqual([specialDay.hasDateHours, specialDay.hours], [true, hours]);
  assert.deepEqual([usualDay.hasDateHours, usualDay.hours], [false, [special('08:00', '10:00', PRICE)]]);
  const open = (await app.anyone('GET', `/venues/${venueId}/availability?date=${day(3)}`)).body.courts[0];
  assert.deepEqual(Object.keys(open).sort(), ['id', 'name', 'slotMinutes', 'slots', 'sport']);

  assertError(await book(player, courtId, at(4, 8)), 400, 'INVALID_SLOT');
  assertError(await book(player, courtId, at(4, 9)), 409, 'PRICE_CHANGED');
  assert.equal((await book(player, courtId, at(4, 21), { expectedPricePaise: PRICE * 3 })).body.pricePaise, PRICE * 3);
  assert.deepEqual((await player.call('GET', `/bookings/${old.id}`)).body, old);

  const { items } = (await app.anyone('GET', '/venues?pageSize=50')).body;
  assert.equal(items.find((venue: { id: string }) => venue.id === venueId).fromPricePaise, PRICE);
  assert.deepEqual((await admin.call('GET', `/admin/venues/${venueId}`)).body.courts[0].hours, weekly);

  // A second edit replaces the first, and an empty list brings the weekly hours back.
  await setHours(courtId, 4, 5, [special('12:00', '13:00')]);
  assert.deepEqual([await starts(venueId, 4), await starts(venueId, 5)], [[at(4, 12)], [at(5, 12)]]);
  assert.equal((await setHours(courtId, 3, 4, [])).status, 204);
  assert.deepEqual([await starts(venueId, 3), await starts(venueId, 5)], [usual(3), [at(5, 12)]]);
});

test('weekly hours count on their own weekday', async () => {
  const hours = [{ weekday: weekdayOf(day(3)), ...special('08:00', '09:00') }];
  const { venueId } = await makeCourt(admin, { hours });
  assert.equal(weekdayOf('2026-12-27'), 0);
  assert.deepEqual([await starts(venueId, 2), await starts(venueId, 3), await starts(venueId, 4)], [[], [at(3, 8)], []]);
});

test('special hours are checked like weekly hours, and a refused edit changes nothing', async () => {
  const { venueId, courtId } = await makeCourt(admin, { hours: everyDay('08:00', '10:00', PRICE), slotMinutes: 90 });
  await setHours(courtId, 1, 1, [special('10:00', '12:00')]);
  const refused: [number, number, unknown, string][] = [
    [1, 1, [special('06:00', '12:00'), special('11:30', '14:00')], 'hours.1'],
    [1, 1, [special('10:00', '11:00')], 'hours.0'],
    [1, 1, [special('06:15', '12:00')], 'hours.0.opens'],
    [1, 1, [special('06:00', '12:00', 0)], 'hours.0.pricePaise'],
    [1, 1, [[]], 'hours'],
    [1, 1, null, 'hours'],
    [-1, 1, [], 'fromDate'],
    [1, 90, [], 'toDate'],
    [2, 1, [], 'toDate'],
  ];
  for (const [from, to, hours, field] of refused) {
    const answer = await setHours(courtId, from, to, hours);
    assertError(answer, 400, 'VALIDATION');
    assert.deepEqual(Object.keys(answer.body.fields), [field]);
  }
  assert.deepEqual(await starts(venueId, 1), [at(1, 10)]);
  assertError(await setHours('7d3f0c52-3f0e-4d7a-9a55-0f5f5f1f2a11', 1, 1, []), 404, 'NOT_FOUND');
  assert.equal((await setHours(courtId, 0, 89, [special('06:00', '09:00')])).status, 204);
  assert.deepEqual(await starts(venueId, 89), [at(89, 6), at(89, 7.5)]);
});

const edits: Record<string, (courtId: string) => Promise<Answer>> = {
  'weekly hours': (courtId) => admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ hours: everyDay('00:00', '24:00', PRICE * 2) })),
  'special hours': (courtId) => setHours(courtId, 1, 1, [special('00:00', '24:00')]),
};

for (const [name, edit] of Object.entries(edits)) {
  test(`an edit of the ${name} and a booking at the same time: the one that came first counts`, async () => {
    player = await app.player();
    for (const editFirst of [true, false]) {
      const { courtId } = await makeCourt(admin);
      const calls = { edit: () => edit(courtId), booking: () => book(player, courtId, at(1, 9)) };
      const pending: Partial<Record<keyof typeof calls, Promise<Answer>>> = {};
      await app.locked('SELECT 1 FROM courts WHERE id = $1 FOR UPDATE', [courtId], async () => {
        const order = editFirst ? (['edit', 'booking'] as const) : (['booking', 'edit'] as const);
        for (const [index, call] of order.entries()) {
          pending[call] = calls[call]();
          await app.waiting(index + 1);
        }
      });
      assert.ok((await pending.edit!).status < 300);
      const booked = await pending.booking!;
      if (editFirst) assertError(booked, 409, 'PRICE_CHANGED');
      else assert.deepEqual([booked.status, booked.body.pricePaise], [201, PRICE]);
    }
  });
}

test('45 minute slots start on quarter hours and can be blocked one by one', async () => {
  player = await app.player();
  const { venueId, courtId } = await makeCourt(admin, { slotMinutes: 45, hours: everyDay('06:00', '08:30', PRICE) });
  assert.deepEqual(await starts(venueId, 1), [at(1, 6), at(1, 6.75), at(1, 7.5)]);
  const block = { courtId, startAt: at(1, 6.75), endAt: at(1, 7.5), reason: 'Repair' };
  assert.equal((await admin.call('POST', '/admin/blocks', block)).status, 201);
  const { slots } = await adminDay(venueId, 1);
  assert.deepEqual(slots.map((slot: { status: string }) => slot.status), ['AVAILABLE', 'BLOCKED', 'AVAILABLE']);
  assert.equal((await book(player, courtId, at(1, 7.5))).body.endAt, at(1, 8.25));
});

test('a court can have 180 minute slots, but not any length', async () => {
  const { venueId, courtId } = await makeCourt(admin, { slotMinutes: 180, hours: everyDay('06:00', '13:00', PRICE) });
  assert.deepEqual(await starts(venueId, 1), [at(1, 6), at(1, 9)]);
  assertError(await admin.call('PUT', `/admin/courts/${courtId}`, courtBody({ slotMinutes: 40 })), 400, 'VALIDATION');
});
