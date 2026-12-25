import { serverApi } from '../src/server/api';
import { ServerData } from '../src/server/ServerData';
import { DiscoverPage } from '../src/venues/DiscoverPage';
import { readVenueFilters, venueFiltersQuery, venuesQuery } from '../src/venues/queries';

// The title template of the root layout does not reach the page next to it.
export const metadata = { title: { absolute: 'Find a court | PlaySlot' } };

export default async function Page({ searchParams }) {
  const params = await searchParams;
  const filters = readVenueFilters((name) => [params[name]].flat()[0] ?? null);
  return (
    <ServerData queries={[venuesQuery(filters, serverApi), venueFiltersQuery(serverApi)]}>
      <DiscoverPage />
    </ServerData>
  );
}
