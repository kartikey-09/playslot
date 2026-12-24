import type { ReactNode } from 'react';
import type { Booking } from '../api/types';
import { dateParts, formatTimeRange, indiaDate } from '../lib/dates';
import { formatPaise } from '../lib/money';
import { SPORT_NAMES } from '../lib/sports';
import './bookings.css';

export function BookingRow({ booking, children }: { booking: Booking; children?: ReactNode }) {
  const { weekday, day, month } = dateParts(indiaDate(booking.startAt));
  const { court, venue } = booking;
  const sport = SPORT_NAMES[court.sport];
  return (
    <li className={`booking ${booking.status === 'CANCELLED' ? 'is-cancelled' : ''}`}>
      <p className="booking-date">
        <span>{weekday}</span> <span className="figure">{day}</span> <span>{month}</span>
      </p>
      <div className="booking-main">
        <h2 className="booking-time figure">{formatTimeRange(booking.startAt, booking.endAt)}</h2>
        <p className="booking-venue">{venue.name}</p>
        <p className="soft">
          {court.name}
          {!court.name.includes(sport) && ` · ${sport}`} · {venue.area}, {venue.city}
        </p>
      </div>
      <div className="booking-side">
        <p className="figure booking-price">{formatPaise(booking.pricePaise)}</p>
        <p>
          <span className="soft">Code</span> <strong>{booking.code}</strong>
        </p>
        {booking.status === 'CANCELLED' && <p className="booking-cancelled">Cancelled</p>}
      </div>
      {children && <div className="booking-more">{children}</div>}
    </li>
  );
}
