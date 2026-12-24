import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../api/client';
import type { AdminBooking, AdminVenueRow } from '../api/types';
import { BookingRow } from '../bookings/BookingRow';
import { CancelBookingDialog } from '../bookings/CancelBookingDialog';
import { Notice } from '../ui/form';
import { Pager, usePageNumber } from '../ui/Pager';
import { SearchBox } from '../ui/SearchBox';
import { Empty, ErrorState, Loading } from '../ui/states';
import { usePageTitle } from '../ui/usePageTitle';
import { useSetFilter } from '../ui/useSetFilter';

const LARGEST_PAGE = 50;

async function allVenues(signal: AbortSignal): Promise<AdminVenueRow[]> {
  const venues: AdminVenueRow[] = [];
  for (let page = 1; ; page++) {
    const result = await api.admin.venues({ page, pageSize: LARGEST_PAGE }, signal);
    venues.push(...result.items);
    if (result.items.length === 0 || venues.length >= result.total) return venues;
  }
}

export default function AdminBookingsPage() {
  usePageTitle('All bookings');
  const [params] = useSearchParams();
  const setFilter = useSetFilter();
  const page = usePageNumber();
  const [cancelling, setCancelling] = useState<AdminBooking | null>(null);
  const [message, setMessage] = useState('');

  const q = params.get('q') ?? '';
  const venueId = params.get('venueId') ?? '';
  const date = params.get('date') ?? '';
  const status = params.get('status') ?? '';
  const venues = useQuery({ queryKey: ['admin', 'all-venues'], queryFn: ({ signal }) => allVenues(signal) });
  const bookings = useQuery({
    queryKey: ['admin', 'bookings', { q, venueId, date, status, page }],
    queryFn: ({ signal }) => api.admin.bookings({ q, venueId, date, status, page }, signal),
    placeholderData: keepPreviousData,
  });
  const isFiltered = Boolean(q || venueId || date || status);

  return (
    <>
      <h1>Bookings</h1>
      <div className="booking-filters">
        <SearchBox label="Code, name, phone or email" value={q} onSearch={(text) => setFilter('q', text)} />
        <label>
          <span className="field-label">Venue</span>
          <select className="input" value={venueId} onChange={(event) => setFilter('venueId', event.target.value)}>
            <option value="">All venues</option>
            {venues.data?.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}, {venue.area}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="field-label">Date</span>
          <input
            type="date"
            className="input"
            value={date}
            onChange={(event) => setFilter('date', event.target.value)}
          />
        </label>
        <label>
          <span className="field-label">Status</span>
          <select className="input" value={status} onChange={(event) => setFilter('status', event.target.value)}>
            <option value="">Any status</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </label>
      </div>

      {isFiltered && (
        <Link className="text-button" to="/admin/bookings">
          Clear filters
        </Link>
      )}

      <div role="status">
        {message && <Notice kind="good">{message}</Notice>}
        {bookings.data && (
          <p className="booking-count">
            {bookings.data.total} {bookings.data.total === 1 ? 'booking' : 'bookings'}
          </p>
        )}
      </div>
      {bookings.isPending && <Loading label="Loading bookings" />}
      {bookings.isError && !bookings.data && <ErrorState error={bookings.error} onRetry={() => bookings.refetch()} />}
      {bookings.data?.total === 0 && (
        <Empty title={isFiltered ? 'No bookings match' : 'No bookings yet'}>
          {isFiltered && <p>Change or clear the filters above.</p>}
        </Empty>
      )}
      <ul className="booking-list">
        {bookings.data?.items.map((booking) => (
          <BookingRow key={booking.id} booking={booking}>
            <p className="booking-contact">
              {booking.contactName} · <a href={`tel:${booking.contactPhone}`}>{booking.contactPhone}</a> ·{' '}
              <a href={`mailto:${booking.userEmail}`}>{booking.userEmail}</a>
            </p>
            {booking.canCancel && (
              <button
                className="text-button text-button-danger"
                onClick={() => {
                  setMessage('');
                  setCancelling(booking);
                }}
              >
                Cancel booking<span className="visually-hidden"> {booking.code}</span>
              </button>
            )}
          </BookingRow>
        ))}
      </ul>
      {bookings.data && <Pager page={page} result={bookings.data} />}

      {cancelling && (
        <CancelBookingDialog
          booking={cancelling}
          cancelBooking={api.admin.cancelBooking}
          onClose={() => setCancelling(null)}
          onCancelled={() => {
            setMessage(`Booking ${cancelling.code} is cancelled.`);
            setCancelling(null);
          }}
        />
      )}
    </>
  );
}
