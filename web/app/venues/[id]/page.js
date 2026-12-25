import { notFound } from 'next/navigation';
import { cache } from 'react';
import { hasCode } from '../../../src/api/client';
import { bookingDates, chosenDate } from '../../../src/lib/dates';
import { serverApi } from '../../../src/server/api';
import { ServerData } from '../../../src/server/ServerData';
import { availabilityQuery, venueQuery } from '../../../src/venues/queries';
import { VenuePage } from '../../../src/venues/VenuePage';

/** One request for both the title and the page. */
const readVenue = cache(async (id) => {
  try {
    return { venue: await serverApi.venue(id) };
  } catch (error) {
    return { isUnknown: hasCode(error, 'NOT_FOUND'), error };
  }
});

export async function generateMetadata({ params }) {
  const { venue } = await readVenue((await params).id);
  return { title: venue?.name ?? 'Venue', description: venue?.description || undefined };
}

export default async function Page({ params, searchParams }) {
  const { id } = await params;
  const { venue, isUnknown, error } = await readVenue(id);
  if (isUnknown) notFound();

  const date = chosenDate([(await searchParams).date].flat()[0], bookingDates());
  const alreadyRead = {
    ...venueQuery(id),
    queryFn: () => {
      if (error) throw error;
      return venue;
    },
  };
  return (
    <ServerData queries={[alreadyRead, availabilityQuery(id, date, serverApi)]}>
      <VenuePage id={id} />
    </ServerData>
  );
}
