import { atMinute } from '../common/time.js';
import type { DayHours } from './hours.js';

export type Reservation = {
  id: string;
  kind: 'BOOKING' | 'BLOCK';
  startAt: Date;
  endAt: Date;
  code: string | null;
  contactName: string | null;
  contactPhone: string | null;
  reason: string | null;
};

export type Slot = {
  startAt: Date;
  endAt: Date;
  pricePaise: number;
  status: 'AVAILABLE' | 'BOOKED' | 'BLOCKED' | 'PAST';
  reservation: Reservation | null;
};

/** The only definition of a slot. `hours` are those in force on the date, `reservations` the confirmed ones of this court. */
export function slotsOfDay(input: {
  date: string;
  slotMinutes: number;
  hours: DayHours[];
  reservations: Reservation[];
  now: Date;
}): Slot[] {
  const { date, slotMinutes, now } = input;
  const slots: Slot[] = [];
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
function reservationIn(reservations: Reservation[], startAt: Date, endAt: Date): Reservation | null {
  const overlapping = reservations.filter((r) => r.startAt < endAt && r.endAt > startAt);
  return overlapping.find((r) => r.kind === 'BOOKING') ?? overlapping[0] ?? null;
}

function statusOf(startAt: Date, reservation: Reservation | null, now: Date): Slot['status'] {
  if (startAt <= now) return 'PAST';
  if (!reservation) return 'AVAILABLE';
  return reservation.kind === 'BOOKING' ? 'BOOKED' : 'BLOCKED';
}
