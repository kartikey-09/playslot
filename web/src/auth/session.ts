import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { User } from '../api/types';

export type Me = { user: User | null };

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: ({ signal }) => api.me(signal), staleTime: 5 * 60_000 });
}

/** A guest has a session, but no account: the app treats them as not signed in. */
export function hasAccount(user: User | null | undefined): user is User & { role: 'USER' | 'ADMIN' } {
  return Boolean(user && user.role !== 'GUEST');
}

/** For the answer of sign in, register and guest. */
export function useStartSession() {
  const queryClient = useQueryClient();
  return async (me: Me) => {
    // An answer to an earlier "who am I" that is still on its way would put the old user back.
    await queryClient.cancelQueries({ queryKey: ['me'] });
    queryClient.setQueryData(['me'], me);
  };
}
