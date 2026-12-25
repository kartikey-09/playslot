'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Loading } from './states';

/** Goes to another page as soon as it is shown. The current page does not stay in the history. */
export function Redirect({ to }) {
  const router = useRouter();
  useEffect(() => router.replace(to), [router, to]);
  return <Loading label="Loading page" />;
}
