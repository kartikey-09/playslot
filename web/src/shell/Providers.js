'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TodayProvider } from '../lib/today';
import { createQueryClient } from './queryClient';

export function Providers({ today, children }) {
  const router = useRouter();
  const [queryClient] = useState(() => createQueryClient((address) => router.replace(address)));
  return (
    <QueryClientProvider client={queryClient}>
      <TodayProvider value={today}>{children}</TodayProvider>
    </QueryClientProvider>
  );
}
