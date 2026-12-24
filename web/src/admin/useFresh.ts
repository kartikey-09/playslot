import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../api/client';

let openings = 0;

/**
 * Data to edit. Saving a form sends every field, so a form that opened on cached data would put old values back.
 * The key is new each time a form opens: there is no data until the server has answered this opening.
 */
function useFresh<T>(queryKey: string[], queryFn: (signal: AbortSignal) => Promise<T>) {
  const [opening] = useState(() => ++openings);
  return useQuery({
    queryKey: [...queryKey, { opening }],
    queryFn: ({ signal }) => queryFn(signal),
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function useFreshVenue(id: string) {
  return useFresh(['admin', 'venue', id], (signal) => api.admin.venue(id, signal));
}

export function useFreshDay(venueId: string, date: string) {
  return useFresh(['admin', 'availability', venueId, date], (signal) => api.admin.availability(venueId, date, signal));
}
