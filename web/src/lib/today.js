'use client';

import { createContext, use, useSyncExternalStore } from 'react';
import { bookingDatesFrom, indiaDate } from './dates';

const ServerToday = createContext('');

export const TodayProvider = ServerToday.Provider;

const neverChanges = () => () => {};

/**
 * The dates that can be booked. The first render in the browser uses the date the server used, so that both give the
 * same page even around midnight. After that the browser's clock counts.
 */
export function useBookingDates() {
  const serverToday = use(ServerToday);
  const today = useSyncExternalStore(
    neverChanges,
    () => indiaDate(new Date()),
    () => serverToday,
  );
  return bookingDatesFrom(today);
}
