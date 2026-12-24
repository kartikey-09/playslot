import { useNavigate } from 'react-router';
import { api } from '../api/client';
import { usePageTitle } from '../ui/usePageTitle';
import { VenueForm } from './VenueForm';

export default function AdminNewVenuePage() {
  usePageTitle('Add venue');
  const navigate = useNavigate();
  return (
    <>
      <h1>Add venue</h1>
      <p className="admin-intro">
        You add its courts, hours and prices in the next step. Players see it once it has a court.
      </p>
      <VenueForm
        action="Add venue"
        save={api.admin.createVenue}
        onSaved={(venue) => navigate(`/admin/venues/${venue.id}`, { replace: true })}
      />
    </>
  );
}
