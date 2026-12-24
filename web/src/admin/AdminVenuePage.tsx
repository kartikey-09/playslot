import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api/client';
import type { AdminCourt } from '../api/types';
import { formatPaise } from '../lib/money';
import { slotLength } from '../lib/slotLength';
import { SPORT_NAMES } from '../lib/sports';
import { CourtArt } from '../ui/CourtArt';
import { Notice } from '../ui/form';
import { ErrorState, Loading } from '../ui/states';
import { usePageTitle } from '../ui/usePageTitle';
import { ActiveLabel } from './AdminVenuesPage';
import { CourtForm } from './CourtForm';
import { useFreshVenue } from './useFresh';
import { VenueForm } from './VenueForm';

export default function AdminVenuePage() {
  const { id = '' } = useParams();
  const query = useFreshVenue(id);
  const [openCourt, setOpenCourt] = useState<string | null>(null);
  const [savedCourt, setSavedCourt] = useState<string | null>(null);
  usePageTitle(query.data ? `Edit ${query.data.name}` : 'Edit venue');

  if (query.isPending) return <Loading label="Loading venue" />;
  if (!query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const venue = query.data;

  function open(court: string | null) {
    setOpenCourt(court);
    setSavedCourt(null);
  }
  function closeSaved(court: AdminCourt) {
    setOpenCourt(null);
    setSavedCourt(court.name);
  }

  return (
    <>
      <div className="admin-head">
        <h1>{venue.name}</h1>
        <Link className="button button-plain" to={`/admin/venues/${venue.id}/slots`}>
          Manage slots
        </Link>
      </div>

      {query.isError && (
        <Notice kind="warning">
          We could not reload this venue, so parts of this page may be old.{' '}
          <button className="text-button" onClick={() => query.refetch()}>
            Try again
          </button>
        </Notice>
      )}

      <section className="admin-section" aria-labelledby="courts-title">
        <h2 id="courts-title">Courts and prices</h2>
        <div role="status">{savedCourt && <Notice kind="good">{savedCourt} is saved.</Notice>}</div>
        {venue.courts.length === 0 && openCourt !== 'new' && (
          <p className="soft">No courts yet. Add one so that players can find this venue.</p>
        )}
        <ul className="admin-list">
          {venue.courts.map((court) => (
            <li key={court.id}>
              {openCourt === court.id ? (
                <CourtEditor venueId={venue.id} courtId={court.id} onSaved={closeSaved} onCancel={() => open(null)} />
              ) : (
                <CourtRow court={court} onEdit={() => open(court.id)} />
              )}
            </li>
          ))}
        </ul>
        {openCourt === 'new' ? (
          <CourtForm
            save={(input) => api.admin.createCourt(venue.id, input)}
            onSaved={closeSaved}
            onCancel={() => open(null)}
          />
        ) : (
          <button className="button" onClick={() => open('new')}>
            Add court
          </button>
        )}
      </section>

      <section className="admin-section" aria-labelledby="venue-title">
        <h2 id="venue-title">Venue details</h2>
        <VenueForm
          key={venue.id}
          venue={venue}
          action="Save venue"
          save={(input) => api.admin.updateVenue(venue.id, input)}
        />
      </section>
    </>
  );
}

type CourtEditorProps = {
  venueId: string;
  courtId: string;
  onSaved: (court: AdminCourt) => void;
  onCancel: () => void;
};

function CourtEditor({ venueId, courtId, onSaved, onCancel }: CourtEditorProps) {
  const query = useFreshVenue(venueId);
  if (query.isPending) return <Loading label="Loading court" />;
  if (!query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return (
    <CourtForm
      court={query.data.courts.find((court) => court.id === courtId)}
      save={(input) => api.admin.updateCourt(courtId, input)}
      onSaved={onSaved}
      onCancel={onCancel}
    />
  );
}

function CourtRow({ court, onEdit }: { court: AdminCourt; onEdit: () => void }) {
  const days = new Set(court.hours.map((window) => window.weekday)).size;
  const prices = court.hours.map((window) => window.pricePaise);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return (
    <div className="admin-row admin-court">
      <CourtArt sport={court.sport} />
      <div>
        <h3>{court.name}</h3>
        <p className="soft">
          {SPORT_NAMES[court.sport]} · {slotLength(court.slotMinutes)} slots
        </p>
        <p className="soft">
          {days === 0
            ? 'No hours set, so nobody can book it'
            : `Open ${days} ${days === 1 ? 'day' : 'days'} a week, ${low === high ? formatPaise(low) : `${formatPaise(low)} to ${formatPaise(high)}`} a slot`}
        </p>
      </div>
      <ActiveLabel active={court.active} />
      <div className="admin-row-actions">
        <button className="button button-plain button-small" onClick={onEdit}>
          Edit<span className="visually-hidden"> {court.name}</span>
        </button>
      </div>
    </div>
  );
}
