import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';

/**
 * Runs these queries on the server and hands their answers to the same queries in the browser.
 * A query that fails here is simply not handed over: the browser then asks by itself and shows its own error.
 */
export async function ServerData({ queries, children }) {
  const queryClient = new QueryClient();
  await Promise.all(queries.map((query) => queryClient.prefetchQuery(query)));
  return <HydrationBoundary state={dehydrate(queryClient)}>{children}</HydrationBoundary>;
}
