'use client';

import { useQuery } from '@tanstack/react-query';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { hasAccount, useMe } from '../auth/session';
import { BookedDialog } from '../booking/BookedDialog';
import { BookingDialog } from '../booking/BookingDialog';
import { formatLongDate } from '../lib/dates';
import { SPORT_NAMES } from '../lib/sports';
import { addressWith, replaceAddress, setFilter } from '../ui/address';
import { CourtSlots, slotClass, SlotFace } from '../ui/CourtSlots';
import { DateStrip, useDateParam } from '../ui/DateStrip';
import { Dialog } from '../ui/Dialog';
import { Notice } from '../ui/form';
import { Link } from '../ui/Link';
import { Empty, ErrorState, Loading } from '../ui/states';
import { availabilityQuery, venueQuery } from './queries';
import { VenuePicture } from './VenuePicture';

const REFRESH_MS = 30_000;
const MOST_COURTS_DRAWN = 8;

export function VenuePage({ id }) {
  const venue = useQuery(venueQuery(id));

  if (venue.isPending) return <Loading label="Loading venue" />;
  if (!venue.data) return <ErrorState error={venue.error} onRetry={() => venue.refetch()} />;
  return <VenueScreen key={id} venue={venue.data} />;
}

function VenueScreen({ venue }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const me = useMe();
  const [booked, setBooked] = useState(null);

  const date = useDateParam();
  const sports = [...new Set(venue.courts.map((court) => court.sport))];
  const sport = sports.find((name) => name === params.get('sport'));
  const pickedCourt = params.get('court');
  const pickedStart = params.get('start');

  const availability = useQuery({ ...availabilityQuery(venue.id, date), refetchInterval: REFRESH_MS });

  // The picked slot lives in the address, so it survives a reload and the trip to sign in or register.
  function addressWithSlot(slot) {
    const next = new URLSearchParams(params);
    next.set('date', date);
    if (slot) {
      next.set('court', slot.court);
      next.set('start', slot.start);
    } else {
      next.delete('court');
      next.delete('start');
    }
    return addressWith(pathname, next);
  }

  function pickSlot(court, start) {
    window.history.pushState({ pickedHere: true }, '', addressWithSlot({ court, start }));
  }

  function closeSlot() {
    if (window.history.state?.pickedHere) window.history.back();
    else replaceAddress(addressWithSlot(null));
  }

  function showBooked(booking) {
    setBooked(booking);
    // The browser's Back button works while the booking is being sent. Only an address that still has the slot changes.
    const now = new URLSearchParams(window.location.search);
    const isStillHere =
      window.location.pathname === pathname && now.get('court') === pickedCourt && now.get('start') === pickedStart;
    if (isStillHere) replaceAddress(addressWithSlot(null));
  }

  const courts = availability.data?.courts.filter((court) => !sport || court.sport === sport) ?? [];
  const court = venue.courts.find((item) => item.id === pickedCourt);
  return (
    <>
      <div className="venue-picture">
        <VenuePicture
          imageUrl={venue.imageUrl}
          sports={venue.courts.slice(0, MOST_COURTS_DRAWN).map((item) => item.sport)}
        />
      </div>
      <div className="page venue">
        <h1>{venue.name}</h1>
        <p className="venue-address">{fullAddress(venue)}</p>
        {venue.description && <p className="venue-about">{venue.description}</p>}

        <DateStrip selected={date} />
        {sports.length > 1 && (
          <SportTabs sports={sports} selected={sport} onSelect={(value) => setFilter('sport', value ?? '')} />
        )}

        <h2 className="venue-day">
          {formatLongDate(date)} <small>Times are in IST</small>
        </h2>
        {availability.isPending && (
          <div className="slots-loading" role="status">
            <span className="visually-hidden">Loading slots</span>
          </div>
        )}
        {availability.isError && !availability.data && (
          <ErrorState error={availability.error} onRetry={() => availability.refetch()} />
        )}
        {availability.isError && availability.data && (
          <div className="slots-stale">
            <Notice kind="warning">
              We could not refresh the slots, so some may be out of date. Trying again soon.
            </Notice>
          </div>
        )}
        {courts.map((item) => (
          <CourtSlots
            key={item.id}
            court={item}
            isGrouped
            renderSlot={(slot) =>
              slot.status === 'AVAILABLE' ? (
                <button className={slotClass(slot)} onClick={() => pickSlot(item.id, slot.startAt)}>
                  <SlotFace slot={slot} />
                </button>
              ) : (
                <div className={slotClass(slot)}>
                  <SlotFace slot={slot} />
                </div>
              )
            }
          />
        ))}
        {availability.data && courts.length === 0 && (
          <Empty title="No courts to book here">
            <p>This venue has no open courts right now.</p>
            <Link className="button" href="/">
              Find another venue
            </Link>
          </Empty>
        )}
      </div>

      {booked && <BookedDialog booking={booked} isGuest={!hasAccount(me.data?.user)} onClose={() => setBooked(null)} />}
      {!booked && !me.data && pickedCourt && pickedStart && (
        <Dialog title="Book this slot" onClose={closeSlot}>
          {me.isError ? (
            <ErrorState error={me.error} onRetry={() => me.refetch()} />
          ) : (
            <Loading label="Opening the booking" />
          )}
        </Dialog>
      )}
      {!booked && me.data && pickedCourt && pickedStart && availability.data && (
        <BookingDialog
          key={`${pickedCourt} ${pickedStart}`}
          venue={venue}
          courtName={court?.name ?? 'This court'}
          sport={court?.sport}
          courtId={pickedCourt}
          startAt={pickedStart}
          slot={availability.data.courts
            .find((item) => item.id === pickedCourt)
            ?.slots.find((slot) => slot.startAt === pickedStart)}
          user={me.data.user}
          address={addressWithSlot({ court: pickedCourt, start: pickedStart })}
          priceCheckFailed={availability.isError}
          onRefresh={() => availability.refetch()}
          onClose={closeSlot}
          onBooked={showBooked}
        />
      )}
    </>
  );
}

/** Admins often type the area and city in the address too, so add only what is missing. */
function fullAddress({ address, area, city }) {
  return [address, ...[area, city].filter((part) => !address.toLowerCase().includes(part.toLowerCase()))].join(', ');
}

function SportTabs({ sports, selected, onSelect }) {
  return (
    <div className="sport-tabs" role="group" aria-label="Show courts for">
      {[undefined, ...sports].map((sport) => (
        <button key={sport ?? 'all'} aria-pressed={sport === selected} onClick={() => onSelect(sport)}>
          {sport ? SPORT_NAMES[sport] : 'All'}
        </button>
      ))}
    </div>
  );
}
