import { MutationCache, notifyManager, QueryCache, QueryClient } from '@tanstack/react-query';
import { hasCode, isUncertain } from '../api/client';
import { hasAccount } from '../auth/session';
import { loginPath } from '../lib/nextPath';
import { currentAddress } from '../ui/address';

// The default is a timer, which leaves a moment after a press in which its button can be pressed again and Escape still
// closes the dialog that is sending.
notifyManager.setScheduler(queueMicrotask);

/** `goTo` replaces the current page with another one. */
export function createQueryClient(goTo) {
  function endSession(error) {
    if (!hasCode(error, 'UNAUTHENTICATED')) return;
    const user = queryClient.getQueryData(['me'])?.user;
    const here = currentAddress();
    queryClient.setQueryData(['me'], { user: null });
    // A guest has no account to sign in to.
    if (hasAccount(user)) goTo(loginPath(here));
  }

  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: endSession }),
    mutationCache: new MutationCache({ onError: endSession }),
    defaultOptions: {
      // "always": without it a request made offline waits silently instead of failing with a message.
      queries: { networkMode: 'always', retry: (failures, error) => failures < 1 && isUncertain(error) },
      mutations: { networkMode: 'always' },
    },
  });

  /**
   * When the user changes, by whatever way (sign in, an ended session, another tab), forget what the last one has seen.
   * Public answers on the screen stay: they are the same for everybody, and a guest is created in the middle of a booking.
   */
  let lastUser;
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success' || event.query.queryKey[0] !== 'me') return;
    const user = event.query.state.data.user;
    const thisUser = user ? `${user.id} ${user.role}` : 'nobody';
    if (lastUser !== undefined && lastUser !== thisUser) {
      queryClient.removeQueries({ type: 'inactive', predicate: (query) => query.queryKey[0] !== 'me' });
      void queryClient.resetQueries({ queryKey: ['bookings'] });
      void queryClient.resetQueries({ queryKey: ['admin'] });
    }
    lastUser = thisUser;
  });

  return queryClient;
}
