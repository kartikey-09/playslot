'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { api } from '../api/client';
import { setFilter } from '../ui/address';
import { Link } from '../ui/Link';
import { Pager, usePageNumber } from '../ui/Pager';
import { SearchBox } from '../ui/SearchBox';
import { Empty, ErrorState, Loading } from '../ui/states';

export function AdminVenuesPage() {
  const params = useSearchParams();
  const page = usePageNumber();
  const q = params.get('q') ?? '';
  const venues = useQuery({
    queryKey: ['admin', 'venues', { q, page }],
    queryFn: ({ signal }) => api.admin.venues({ q, page }, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <div className="admin-head">
        <h1>Venues</h1>
        <Link className="button" href="/admin/venues/new">
          Add venue
        </Link>
      </div>
      <SearchBox label="Find a venue" value={q} onSearch={(text) => setFilter('q', text)} />

      {venues.isPending && <Loading label="Loading venues" />}
      {venues.isError && !venues.data && <ErrorState error={venues.error} onRetry={() => venues.refetch()} />}
      {venues.data?.total === 0 && (
        <Empty title={q ? 'No venues match' : 'No venues yet'}>
          <p>{q ? 'Try a shorter search.' : 'Add your first venue, then give it courts and hours.'}</p>
        </Empty>
      )}
      <ul className="admin-list">
        {venues.data?.items.map((venue) => (
          <li key={venue.id} className="admin-row">
            <div>
              <h2>
                <Link href={`/admin/venues/${venue.id}`}>{venue.name}</Link>
              </h2>
              <p className="soft">
                {venue.area}, {venue.city} · {venue.courtCount} {venue.courtCount === 1 ? 'court' : 'courts'}
              </p>
            </div>
            <ActiveLabel active={venue.active} />
            <div className="admin-row-actions">
              <Link className="button button-plain button-small" href={`/admin/venues/${venue.id}`}>
                Edit<span className="visually-hidden"> {venue.name}</span>
              </Link>
              <Link className="button button-plain button-small" href={`/admin/venues/${venue.id}/slots`}>
                Slots<span className="visually-hidden"> of {venue.name}</span>
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {venues.data && <Pager page={page} result={venues.data} />}
    </>
  );
}

export function ActiveLabel({ active }) {
  return <p className={active ? 'label label-active' : 'label'}>{active ? 'Active' : 'Hidden'}</p>;
}
