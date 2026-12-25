import { atMinute } from '../common/time.js';

/**
 * The only definition of a slot. `hours` are those in force on the date, `reservations` the confirmed ones of this court.
 * @param {{date: string, slotMinutes: number, now: Date,
 *   hours: {opensMin: number, closesMin: number, pricePaise: number}[],
 *   reservations: {id: string, kind: 'BOOKING'|'BLOCK', startAt: Date, endAt: Date}[]}} input
 */
export function slotsOfDay(input) {
  const { date, slotMinutes, now } = input;
  const slots = [];
  for (const { opensMin, closesMin, pricePaise } of input.hours) {
    for (let start = opensMin; start + slotMinutes <= closesMin; start += slotMinutes) {
      const startAt = atMinute(date, start);
      const endAt = atMinute(date, start + slotMinutes);
      const reservation = reservationIn(input.reservations, startAt, endAt);
      slots.push({ startAt, endAt, pricePaise, status: statusOf(startAt, reservation, now), reservation });
    }
  }
  return slots;
}

/** After an hours edit one slot can overlap several reservations. A booking matters more than a block. */
function reservationIn(reservations, startAt, endAt) {
  const overlapping = reservations.filter((r) => r.startAt < endAt && r.endAt > startAt);
  return overlapping.find((r) => r.kind === 'BOOKING') ?? overlapping[0] ?? null;
}

function statusOf(startAt, reservation, now) {
  if (startAt <= now) return 'PAST';
  if (!reservation) return 'AVAILABLE';
  return reservation.kind === 'BOOKING' ? 'BOOKED' : 'BLOCKED';
}
