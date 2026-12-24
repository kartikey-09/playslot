import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { api } from '../api/client';
import type { Sport } from '../api/types';
import { isSport, SPORT_NAMES } from '../lib/sports';
import { CourtArt } from '../ui/CourtArt';
import { Pager, usePageNumber } from '../ui/Pager';
import { SearchBox } from '../ui/SearchBox';
import { Empty, ErrorState } from '../ui/states';
import { useSetFilter } from '../ui/useSetFilter';
import { usePageTitle } from '../ui/usePageTitle';
import './discover.css';
import { VenueCard } from './VenueCard';

export function DiscoverPage() {
  usePageTitle('Find a court');
  const [params] = useSearchParams();
  const setFilter = useSetFilter();
  const page = usePageNumber();
  const q = params.get('q') ?? '';
  const city = params.get('city') ?? '';
  const sportParam = params.get('sport');
  const sport = isSport(sportParam) ? sportParam : undefined;

  const filters = useQuery({
    queryKey: ['venue-filters'],
    queryFn: ({ signal }) => api.venueFilters(signal),
    staleTime: 5 * 60_000,
  });
  const venues = useQuery({
    queryKey: ['venues', { q, sport, city, page }],
    queryFn: ({ signal }) => api.venues({ q, sport, city, page }, signal),
    placeholderData: keepPreviousData,
  });

  const cities = filters.data?.cities ?? [];
  const total = venues.data?.total;
  return (
    <>
      <section className="discover-hero" aria-label="Search">
        <div className="discover-court">
          <CourtArt sport="BADMINTON" />
        </div>
        <div className="discover-hero-inner">
          <h1>Find a court, book your slot</h1>
          <SearchBox
            label="Search venues"
            placeholder="Name, sport, area or address"
            value={q}
            onSearch={(text) => setFilter('q', text)}
          />
        </div>
      </section>

      <div className="page discover">
        {filters.data && filters.data.sports.length > 0 && (
          <SportFilter sports={filters.data.sports} selected={sport} onSelect={(value) => setFilter('sport', value)} />
        )}

        <div className="discover-bar">
          <p role="status" className="discover-count">
            {total !== undefined && `${total} ${total === 1 ? 'venue' : 'venues'}`}
          </p>
          <label className="discover-city">
            <span>City</span>
            <select className="input" value={city} onChange={(event) => setFilter('city', event.target.value)}>
              <option value="">All cities</option>
              {city && !cities.includes(city) && <option>{city}</option>}
              {cities.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        </div>

        {venues.isPending && <CardSkeletons />}
        {venues.isError && !venues.data && <ErrorState error={venues.error} onRetry={() => venues.refetch()} />}
        {total === 0 && (
          <Empty title="No venues match">
            <p>Try another sport or city, or a shorter search.</p>
            <Link className="button" to="/">
              Clear search and filters
            </Link>
          </Empty>
        )}
        {venues.data && venues.data.items.length > 0 && (
          <>
            <h2 className="visually-hidden">Venues</h2>
            <ul className={`venue-list ${venues.isPlaceholderData ? 'is-stale' : ''}`}>
              {venues.data.items.map((venue) => (
                <VenueCard key={venue.id} venue={venue} sport={sport} />
              ))}
            </ul>
          </>
        )}
        {venues.data && <Pager page={page} result={venues.data} />}
      </div>
    </>
  );
}

type SportFilterProps = { sports: Sport[]; selected: Sport | undefined; onSelect: (sport: string) => void };

function SportFilter({ sports, selected, onSelect }: SportFilterProps) {
  return (
    <div className="sport-filter" role="group" aria-label="Sport">
      <button className="sport-tile" aria-pressed={!selected} onClick={() => onSelect('')}>
        <span className="sport-tile-all" aria-hidden="true" />
        All sports
      </button>
      {sports.map((sport) => (
        <button key={sport} className="sport-tile" aria-pressed={selected === sport} onClick={() => onSelect(sport)}>
          <CourtArt sport={sport} />
          {SPORT_NAMES[sport]}
        </button>
      ))}
    </div>
  );
}

function CardSkeletons() {
  return (
    <div className="venue-list" role="status">
      <span className="visually-hidden">Loading venues</span>
      {Array.from({ length: 6 }, (_, i) => (
        <div className="venue-skeleton" key={i} />
      ))}
    </div>
  );
}
