'use client';

import { useRouter } from 'next/navigation';
import { api } from '../api/client';
import { isLeaving } from '../ui/Link';
import { VenueForm } from './VenueForm';

export function AdminNewVenuePage() {
  const router = useRouter();
  return (
    <>
      <h1>Add venue</h1>
      <p className="admin-intro">
        You add its courts, hours and prices in the next step. Players see it once it has a court.
      </p>
      <VenueForm
        action="Add venue"
        save={api.admin.createVenue}
        onSaved={(venue) => !isLeaving() && router.replace(`/admin/venues/${venue.id}`)}
      />
    </>
  );
}
