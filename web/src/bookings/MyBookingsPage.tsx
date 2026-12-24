import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../api/client';
import type { Booking, BookingScope } from '../api/types';
import { hasAccount, useMe } from '../auth/session';
import { loginPath } from '../lib/nextPath';
import { Notice } from '../ui/form';
import { Pager, usePageNumber } from '../ui/Pager';
import { Empty, ErrorState, Loading } from '../ui/states';
import { usePageTitle } from '../ui/usePageTitle';
import { BookingRow } from './BookingRow';
import { CancelBookingDialog } from './CancelBookingDialog';

const SCOPES: Record<BookingScope, { name: string; empty: string }> = {
  upcoming: { name: 'Upcoming', empty: 'No upcoming bookings' },
  past: { name: 'Past', empty: 'No past bookings' },
  cancelled: { name: 'Cancelled', empty: 'No cancelled bookings' },
};

export function MyBookingsPage() {
  usePageTitle('My bookings');
  const me = useMe();
  const user = me.data?.user;
  return (
    <div className="page">
      <h1>My bookings</h1>
      {me.isPending && <Loading label="Loading your bookings" />}
      {me.isError && !me.data && <ErrorState error={me.error} onRetry={() => me.refetch()} />}
      {user === null && (
        <Empty title="No bookings in this browser">
          <p>Book a slot and it shows up here. If you have an account, sign in to see its bookings.</p>
          <Link className="button" to={loginPath('/bookings')}>
            Sign in to see bookings
          </Link>
          <Link to="/">Find a court</Link>
        </Empty>
      )}
      {user && <BookingTabs isGuest={!hasAccount(user)} />}
    </div>
  );
}

function BookingTabs({ isGuest }: { isGuest: boolean }) {
  const [params] = useSearchParams();
  const page = usePageNumber();
  const wanted = params.get('scope');
  const scope: BookingScope = wanted === 'past' || wanted === 'cancelled' ? wanted : 'upcoming';
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [cancelledCode, setCancelledCode] = useState<string | null>(null);

  const bookings = useQuery({
    queryKey: ['bookings', scope, page],
    queryFn: ({ signal }) => api.bookings(scope, page, signal),
  });

  return (
    <>
      {isGuest && (
        <div className="guest-offer">
          <p>These bookings are kept in this browser only. With an account you see them everywhere.</p>
          <Link className="button button-plain button-small" to="/register?next=/bookings">
            Create an account
          </Link>
        </div>
      )}
      <nav className="tabs" aria-label="Bookings">
        {(Object.keys(SCOPES) as BookingScope[]).map((name) => (
          <Link
            key={name}
            to={`/bookings?scope=${name}`}
            aria-current={name === scope ? 'page' : undefined}
            onClick={() => setCancelledCode(null)}
          >
            {SCOPES[name].name}
          </Link>
        ))}
      </nav>

      <div role="status">
        {cancelledCode && <Notice kind="good">Booking {cancelledCode} is cancelled. You have nothing to pay.</Notice>}
      </div>

      {bookings.isPending && <Loading label="Loading your bookings" />}
      {bookings.isError && !bookings.data && <ErrorState error={bookings.error} onRetry={() => bookings.refetch()} />}
      {bookings.data?.total === 0 && (
        <Empty title={SCOPES[scope].empty}>
          {scope === 'upcoming' && (
            <>
              <p>Pick a venue, choose a free slot and it shows up here.</p>
              <Link className="button" to="/">
                Find a court
              </Link>
            </>
          )}
        </Empty>
      )}
      {bookings.data && bookings.data.items.length > 0 && (
        <ul className="booking-list">
          {bookings.data.items.map((booking) => (
            <BookingRow key={booking.id} booking={booking}>
              <div className="booking-actions">
                {booking.venue.active && (
                  <Link className="text-button" to={`/venues/${booking.venue.id}`}>
                    {scope === 'upcoming' ? 'Venue page' : 'Book here again'}
                  </Link>
                )}
                {booking.canCancel && (
                  <button className="text-button text-button-danger" onClick={() => setCancelling(booking)}>
                    Cancel booking
                    <span className="visually-hidden"> {booking.code}</span>
                  </button>
                )}
              </div>
            </BookingRow>
          ))}
        </ul>
      )}
      {bookings.data && <Pager page={page} result={bookings.data} />}

      {cancelling && (
        <CancelBookingDialog
          booking={cancelling}
          cancelBooking={api.cancelBooking}
          onClose={() => setCancelling(null)}
          onCancelled={() => {
            setCancelledCode(cancelling.code);
            setCancelling(null);
          }}
        />
      )}
    </>
  );
}
