import { api } from '../api/client';
import { parsePage } from '../lib/pages';
import { isSport } from '../lib/sports';

/**
 * The page usually arrives with these answers, so the browser does not ask again right after showing it.
 * Focus always asks, as does the timer of the slots.
 */
const WITH_PAGE = { staleTime: 10_000, refetchOnWindowFocus: 'always' };

/** The filters in an address. `get` gives the text of one parameter. */
export function readVenueFilters(get) {
  const sport = get('sport');
  return {
    q: get('q') ?? '',
    sport: isSport(sport) ? sport : undefined,
    city: get('city') ?? '',
    page: parsePage(get('page')),
  };
}

export const venuesQuery = (filters, from = api) => ({
  queryKey: ['venues', filters],
  queryFn: ({ signal }) => from.venues(filters, signal),
  ...WITH_PAGE,
});

export const venueFiltersQuery = (from = api) => ({
  queryKey: ['venue-filters'],
  queryFn: ({ signal }) => from.venueFilters(signal),
  staleTime: 5 * 60_000,
});

export const venueQuery = (id, from = api) => ({
  queryKey: ['venue', id],
  queryFn: ({ signal }) => from.venue(id, signal),
  ...WITH_PAGE,
});

export const availabilityQuery = (venueId, date, from = api) => ({
  queryKey: ['availability', venueId, date],
  queryFn: ({ signal }) => from.availability(venueId, date, signal),
  ...WITH_PAGE,
});
