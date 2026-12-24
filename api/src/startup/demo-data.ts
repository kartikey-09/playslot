import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import { hashPassword } from '../auth/passwords.js';
import { bookingCode } from '../bookings/bookings.service.js';
import type { Queryable, Row } from '../common/db.js';
import { addDays, atMinute, dateInIndia } from '../common/time.js';
import { type DayHours, hoursInForce } from '../venues/hours.js';
import { slotsOfDay } from '../venues/slots.js';
import type { Sport } from '../venues/venues.dto.js';

type DemoCourt = { name: string; sport: Sport; slotMinutes: number; rupees: number };
type DemoVenue = {
  name: string; area: string; city: string; address: string; description: string; closesHour: number; courts: DemoCourt[];
};

const court = (name: string, sport: Sport, slotMinutes: number, rupees: number): DemoCourt => ({
  name, sport, slotMinutes, rupees,
});

const VENUES: DemoVenue[] = [
  {
    name: 'Neem Court Badminton Hall', area: 'Saket', city: 'Delhi', address: '14 Neem Lane, Saket, New Delhi 110017',
    description: 'Indoor hall with wooden floors and non-glare lights. Rackets for rent at the desk.', closesHour: 22,
    courts: [
      court('Court 1', 'BADMINTON', 60, 400), court('Court 2', 'BADMINTON', 60, 400),
      court('Court 3', 'BADMINTON', 60, 350), court('Table 1', 'TABLE_TENNIS', 30, 150),
    ],
  },
  {
    name: 'Yamuna Bend Turf', area: 'Mayur Vihar', city: 'Delhi', address: '3 Riverside Road, Mayur Vihar Phase 1, Delhi 110091',
    description: 'Floodlit artificial turf for five and seven a side. Bibs and balls included.', closesHour: 24,
    courts: [court('Turf A', 'FOOTBALL', 60, 1200), court('Turf B', 'FOOTBALL', 60, 1500), court('Box Cricket', 'CRICKET', 180, 3600)],
  },
  {
    name: 'Aravalli Racquet Yard', area: 'Sector 54', city: 'Gurugram', address: 'Plot 22, Sector 54, Gurugram 122011',
    description: 'Outdoor hard courts and two padel cages with a small cafe.', closesHour: 21,
    courts: [court('Padel 1', 'PADEL', 90, 1800), court('Padel 2', 'PADEL', 90, 1800), court('Tennis Court', 'TENNIS', 60, 700)],
  },
  {
    name: 'Second Serve Pickle Club', area: 'Sector 24', city: 'Gurugram', address: '8 Cedar Street, Sector 24, Gurugram 122002',
    description: 'Four-line pickleball courts under a covered roof, open in the rain.', closesHour: 22,
    courts: [court('Court 1', 'PICKLEBALL', 60, 500), court('Court 2', 'PICKLEBALL', 60, 500)],
  },
  {
    name: 'Banyan Sports Park', area: 'Sector 78', city: 'Noida', address: '5 Banyan Avenue, Sector 78, Noida 201305',
    description: 'Neighbourhood park with a full basketball court and cricket nets.', closesHour: 22,
    courts: [court('Main Court', 'BASKETBALL', 60, 800), court('Net 1', 'CRICKET', 60, 600), court('Net 2', 'CRICKET', 60, 600)],
  },
  {
    name: 'Lakeview Tennis Terrace', area: 'Indiranagar', city: 'Bengaluru', address: '41 Lakeview Cross, Indiranagar, Bengaluru 560038',
    description: 'Two synthetic tennis courts with coaching in the mornings.', closesHour: 21,
    courts: [court('North Court', 'TENNIS', 60, 750), court('South Court', 'TENNIS', 60, 750)],
  },
  {
    name: 'Gulmohar Indoor Arena', area: 'HSR Layout', city: 'Bengaluru', address: '19 Gulmohar Main Road, HSR Layout, Bengaluru 560102',
    description: 'Air-conditioned arena for badminton, table tennis and pickleball.', closesHour: 24,
    courts: [
      court('Badminton 1', 'BADMINTON', 60, 450), court('Badminton 2', 'BADMINTON', 45, 350),
      court('Pickleball', 'PICKLEBALL', 60, 550), court('Table 1', 'TABLE_TENNIS', 30, 180),
    ],
  },
  {
    name: 'Monsoon Five Football', area: 'Andheri West', city: 'Mumbai', address: '27 Harbour View Road, Andheri West, Mumbai 400053',
    description: 'Rooftop five-a-side turf with changing rooms and drinking water.', closesHour: 24,
    courts: [court('Rooftop Turf', 'FOOTBALL', 60, 1600)],
  },
];

/** Venue and court are positions in VENUES. Few belong to the demo player, whose limit is 10 upcoming bookings. */
const BOOKINGS: { venue: number; court: number; day: number; hour: number; player: 'demo' | 'other' }[] = [
  { venue: 0, court: 0, day: -2, hour: 19, player: 'demo' },
  { venue: 0, court: 0, day: 1, hour: 19, player: 'demo' },
  { venue: 2, court: 0, day: 3, hour: 18, player: 'demo' },
  { venue: 0, court: 0, day: 1, hour: 7, player: 'other' },
  { venue: 0, court: 1, day: 1, hour: 20, player: 'other' },
  { venue: 1, court: 0, day: 1, hour: 21, player: 'other' },
  { venue: 1, court: 2, day: 2, hour: 18, player: 'other' },
  { venue: 5, court: 0, day: 2, hour: 6, player: 'other' },
  { venue: 6, court: 2, day: 1, hour: 18, player: 'other' },
  { venue: 7, court: 0, day: 2, hour: 20, player: 'other' },
];

/** Shorter and dearer than usual on one day: a festival at Banyan Sports Park. */
const SPECIAL_DAY = { venue: 4, court: 0, day: 4, opensMin: 10 * 60, closesMin: 16 * 60, pricePaise: 100_000 };

/** Weekday evenings and all of the weekend cost 40% more. */
function weeklyHours(closesHour: number, rupees: number): (DayHours & { weekday: number })[] {
  const normal = rupees * 100;
  const peak = Math.round((rupees * 1.4) / 10) * 1000;
  return [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) =>
    weekday === 0 || weekday === 6
      ? [{ weekday, opensMin: 6 * 60, closesMin: closesHour * 60, pricePaise: peak }]
      : [
          { weekday, opensMin: 6 * 60, closesMin: 18 * 60, pricePaise: normal },
          { weekday, opensMin: 18 * 60, closesMin: closesHour * 60, pricePaise: peak },
        ],
  );
}

export async function seedDemo(client: pg.Client): Promise<void> {
  const insert = async (sql: string, values: unknown[]): Promise<string> =>
    (await client.query<{ id: string }>(`${sql} RETURNING id`, values)).rows[0]!.id;

  if ((await client.query('SELECT 1 FROM venues LIMIT 1')).rows.length > 0) return;

  const addPlayer = async (name: string, email: string, phone: string, password: string) => {
    const { rows } = await client.query<{ id: string }>(`SELECT id FROM users WHERE lower(email) = $1 AND role <> 'GUEST'`, [email]);
    return rows[0]?.id ?? insert('INSERT INTO users (name, email, phone, password_hash) VALUES ($1, $2, $3, $4)',
      [name, email, phone, await hashPassword(password)]);
  };
  const players = {
    demo: { id: await addPlayer('Demo Player', 'player@playslot.test', '+919000000001', 'play-slot-demo'), name: 'Demo Player', phone: '+919000000001' },
    other: { id: await addPlayer('Asha Verma', 'asha@playslot.test', '+919000000002', randomBytes(24).toString('hex')), name: 'Asha Verma', phone: '+919000000002' },
  };

  const courtIds: string[][] = [];
  for (const venue of VENUES) {
    const venueId = await insert('INSERT INTO venues (name, description, address, area, city) VALUES ($1, $2, $3, $4, $5)',
      [venue.name, venue.description, venue.address, venue.area, venue.city]);
    const ids: string[] = [];
    for (const { name, sport, slotMinutes, rupees } of venue.courts) {
      const courtId = await insert('INSERT INTO courts (venue_id, name, sport, slot_minutes) VALUES ($1, $2, $3, $4)',
        [venueId, name, sport, slotMinutes]);
      for (const hours of weeklyHours(venue.closesHour, rupees)) {
        await insert('INSERT INTO court_hours (court_id, weekday, opens_min, closes_min, price_paise) VALUES ($1, $2, $3, $4, $5)',
          [courtId, hours.weekday, hours.opensMin, hours.closesMin, hours.pricePaise]);
      }
      ids.push(courtId);
    }
    courtIds.push(ids);
  }

  const now = new Date();
  const today = dateInIndia(now);
  await insert('INSERT INTO court_date_hours (court_id, date, opens_min, closes_min, price_paise) VALUES ($1, $2, $3, $4, $5)',
    [courtIds[SPECIAL_DAY.venue]![SPECIAL_DAY.court], addDays(today, SPECIAL_DAY.day), SPECIAL_DAY.opensMin, SPECIAL_DAY.closesMin, SPECIAL_DAY.pricePaise]);

  const db: Queryable = { query: async <T extends Row>(sql: string, values?: unknown[]) => (await client.query<T>(sql, values)).rows };
  for (const booking of BOOKINGS) {
    const venue = VENUES[booking.venue]!;
    const { slotMinutes } = venue.courts[booking.court]!;
    const courtId = courtIds[booking.venue]![booking.court]!;
    const date = addDays(today, booking.day);
    const startAt = atMinute(date, booking.hour * 60);
    const slot = slotsOfDay({ date, slotMinutes, hours: await hoursInForce(db, [courtId], date), reservations: [], now })
      .find((candidate) => candidate.startAt.getTime() === startAt.getTime());
    if (!slot) throw new Error(`Demo booking at ${venue.name}, ${booking.hour}:00 is not a slot`);
    const player = players[booking.player];
    await insert(
      `INSERT INTO reservations (kind, court_id, start_at, end_at, created_by, code, contact_name, contact_phone,
                                 contact_email, price_paise)
       VALUES ('BOOKING', $1, $2, $3, $4, $5, $6, $7, (SELECT email FROM users WHERE id = $4), $8)`,
      [courtId, slot.startAt, slot.endAt, player.id, bookingCode(), player.name, player.phone, slot.pricePaise],
    );
  }

  const { rows: admins } = await client.query<{ id: string }>(`SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1`);
  const tomorrow = addDays(today, 1);
  await insert(
    `INSERT INTO reservations (kind, court_id, start_at, end_at, created_by, block_reason) VALUES ('BLOCK', $1, $2, $3, $4, $5)`,
    [courtIds[0]![1], atMinute(tomorrow, 10 * 60), atMinute(tomorrow, 12 * 60), admins[0]?.id ?? players.other.id, 'Floor repair'],
  );
}
