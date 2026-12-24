import { Link } from 'react-router';
import type { Booking } from '../api/types';
import { formatPaise } from '../lib/money';
import { Dialog } from '../ui/Dialog';
import { SlotSummary } from './SlotSummary';

type BookedDialogProps = { booking: Booking; isGuest: boolean; onClose: () => void };

export function BookedDialog({ booking, isGuest, onClose }: BookedDialogProps) {
  return (
    <Dialog title="Your slot is booked" onClose={onClose}>
      <SlotSummary
        startAt={booking.startAt}
        endAt={booking.endAt}
        pricePaise={booking.pricePaise}
        sport={booking.court.sport}
        place={`${booking.court.name}, ${booking.venue.name}`}
      />
      <p>Booking code</p>
      <p className="booking-code figure">{booking.code}</p>
      <p>
        Show this code at the venue and pay {formatPaise(booking.pricePaise)} there.
        {isGuest && ' My bookings keeps it in this browser only, so note the code.'}
      </p>
      <div className="dialog-actions">
        <Link className="button" to="/bookings">
          My bookings
        </Link>
        <button className="button button-plain" onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  );
}
