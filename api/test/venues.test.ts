import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { slotsOfDay } from '../dist/venues/slots.js';
import {
  type App, assertError, courtBody, day, everyDay, makeCourt, type Player, PRICE, resetDatabase, startApp, venueBody,
} from './support.ts';

let app: App;
let admin: Player;

before(async () => {
  await resetDatabase();
  app = await startApp();
  admin = await app.admin();
});
after(() => app.close());

test('slots: times are India time, a leftover is dropped, 24:00 is the last end', () => {
  const slots = slotsOfDay({
    date: '2026-12-27',
    slotMinutes: 60,
    hours: [{ opensMin: 120, closesMin: 210, pricePaise: 1 }, { opensMin: 1320, closesMin: 1440, pricePaise: 2 }],
    reservations: [],
    now: new Date('2026-12-26T20:30:00Z'), // 02:00 in India: the first slot starts now
  });
  assert.deepEqual(
    slots.map((slot) => [slot.startAt.toISOString(), slot.endAt.toISOString(), slot.pricePaise, slot.status]),
    [
      ['2026-12-26T20:30:00.000Z', '2026-12-26T21:30:00.000Z', 1, 'PAST'],
      ['2026-12-27T16:30:00.000Z', '2026-12-27T17:30:00.000Z', 2, 'AVAILABLE'],
      ['2026-12-27T17:30:00.000Z', '2026-12-27T18:30:00.000Z', 2, 'AVAILABLE'],
    ],
  );
});

test('the list shows active venues with an active court, and filters them', async () => {
  const add = async (venue: object, courts: object[]) => {
    const { body } = await admin.call('POST', '/admin/venues', venueBody(venue));
    for (const court of courts) await admin.call('POST', `/admin/venues/${body.id}/courts`, courtBody(court));
    return body.id as string;
  };
  const noHours = { name: 'B', sport: 'TENNIS', hours: [] };
  const alpha = await add({ name: 'Alpha 100%', city: 'Pune' }, [{ name: 'A', hours: everyDay('06:00', '10:00', 700) }, noHours]);
  const beta = await add({ name: 'beta', city: 'Mumbai', area: 'Worli' }, [noHours]);
  await add({ name: 'Closed', city: 'Pune', active: false }, [{}]);
  await add({ name: 'Empty', city: 'Agra' }, [{ active: false }]);

  const list = async (query: string) => (await app.anyone('GET', `/venues?${query}`)).body;
  assert.deepEqual(await list(''), {
    items: [
      { id: alpha, name: 'Alpha 100%', area: 'Saket', city: 'Pune', imageUrl: null, sports: ['BADMINTON', 'TENNIS'], fromPricePaise: 700, courtCount: 2 },
      { id: beta, name: 'beta', area: 'Worli', city: 'Mumbai', imageUrl: null, sports: ['TENNIS'], fromPricePaise: null, courtCount: 1 },
    ],
    total: 2, page: 1, pageSize: 12,
  });
  const names = async (query: string) => (await list(query)).items.map((venue: { name: string }) => venue.name);
  assert.deepEqual(await names('q=worl'), ['beta']);
  assert.deepEqual(await names('q=%25'), ['Alpha 100%'], 'a percent sign is plain text');
  assert.deepEqual(await names('sport=BADMINTON'), ['Alpha 100%']);
  assert.deepEqual(await names('city=mumbai'), ['beta']);
  const second = await list('pageSize=1&page=2');
  assert.deepEqual([second.total, second.items.length, second.items[0].id], [2, 1, beta]);
  assert.deepEqual((await app.anyone('GET', '/venues/filters')).body, { sports: ['BADMINTON', 'TENNIS'], cities: ['Mumbai', 'Pune'] });
});

test('every word of a search must match, in any field or sport', async () => {
  const name = 'Zenith Arena';
  const { body } = await admin.call('POST', '/admin/venues', venueBody({ name, address: '9 Orchid Lane', area: 'Baner', city: 'Pune' }));
  await admin.call('POST', `/admin/venues/${body.id}/courts`, courtBody({ sport: 'TABLE_TENNIS' }));
  await admin.call('POST', `/admin/venues/${body.id}/courts`, courtBody({ name: 'Old', sport: 'CRICKET', active: false }));
  const finds = async (q: string) => {
    const { items } = (await app.anyone('GET', `/venues?pageSize=50&q=${encodeURIComponent(q)}`)).body;
    return items.some((venue: { id: string }) => venue.id === body.id);
  };
  for (const q of ['table tennis', 'Tennis, PUNE', 'orchid', '  baner   zenith ', 'arena pune table']) {
    assert.equal(await finds(q), true, q);
  }
  for (const q of ['table mumbai', 'arena9', 'cricket pune', 'tennis football']) assert.equal(await finds(q), false, q);
  assert.equal((await app.anyone('GET', `/venues?q=${'a%20'.repeat(33)}`)).status, 200);
});

test('with a sport filter the "from" price is for that sport, the rest is for the whole venue', async () => {
  const { venueId } = await makeCourt(admin, { hours: everyDay('06:00', '10:00', 700) });
  await admin.call('POST', `/admin/venues/${venueId}/courts`, courtBody({ name: 'T', sport: 'TENNIS', hours: everyDay('06:00', '10:00', 300) }));
  const card = async (query: string) => {
    const { items } = (await app.anyone('GET', `/venues?pageSize=50&${query}`)).body;
    const { sports, courtCount, fromPricePaise } = items.find((venue: { id: string }) => venue.id === venueId);
    return { sports, courtCount, fromPricePaise };
  };
  const whole = { sports: ['BADMINTON', 'TENNIS'], courtCount: 2 };
  assert.deepEqual(await card(''), { ...whole, fromPricePaise: 300 });
  assert.deepEqual(await card('sport=TENNIS'), { ...whole, fromPricePaise: 300 });
  assert.deepEqual(await card('sport=BADMINTON'), { ...whole, fromPricePaise: 700 });
});

test('a page far past the end is empty, a page that is not a positive whole number is refused', async () => {
  await makeCourt(admin);
  for (const page of ['1000001', '99999999999999999999', '9'.repeat(400)]) {
    for (const answer of [
      await app.anyone('GET', `/venues?page=${page}&pageSize=50`),
      await admin.call('GET', `/admin/venues?page=${page}`),
    ]) {
      assert.deepEqual([answer.status, answer.body.items], [200, []]);
      assert.ok(answer.body.total > 0);
    }
  }
  for (const page of ['0', '-1', '1.5', 'x']) assertError(await app.anyone('GET', `/venues?page=${page}`), 400, 'VALIDATION');
});

test('a venue shows its active courts only', async () => {
  const { venueId, courtId } = await makeCourt(admin);
  await admin.call('POST', `/admin/venues/${venueId}/courts`, courtBody({ name: 'Hidden', active: false }));
  const court = { id: courtId, name: 'Court 1', sport: 'BADMINTON', slotMinutes: 60 };
  assert.deepEqual((await app.anyone('GET', `/venues/${venueId}`)).body.courts, [court]);
  const { body } = await app.anyone('GET', `/venues/${venueId}/availability?date=${day(89)}`);
  assert.deepEqual([body.date, body.courts.length, body.courts[0].slots.length], [day(89), 1, 24]);
  assert.deepEqual(Object.keys(body.courts[0].slots[0]).sort(), ['endAt', 'pricePaise', 'startAt', 'status']);
  assert.equal(body.courts[0].slots[0].pricePaise, PRICE);
});

test('availability needs a real date inside the 90 days', async () => {
  const { venueId } = await makeCourt(admin);
  for (const date of ['', '2026-02-30', '24-12-2026', day(-1), day(90)]) {
    assertError(await app.anyone('GET', `/venues/${venueId}/availability?date=${date}`), 400, 'VALIDATION');
  }
});
