import type {
  AdminAvailability,
  AdminBooking,
  AdminCourt,
  AdminVenue,
  AdminVenueRow,
  Availability,
  Booking,
  BookingScope,
  CourtInput,
  DateHoursInput,
  NewBlock,
  NewBooking,
  Page,
  Sport,
  User,
  Venue,
  VenueCard,
  VenueInput,
} from './types';

const TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  constructor(
    /** 0 when no answer arrived. */
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** True when the server may have done the work although we got no proper answer. */
export function isUncertain(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
}

export function hasCode(error: unknown, code: string): error is ApiError {
  return error instanceof ApiError && error.code === code;
}

type Options = {
  method?: 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

async function request<T>(path: string, { method, body, headers, signal }: Options = {}): Promise<T> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  let text: string;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'NETWORK', 'We could not reach PlaySlot. Check your connection and try again.');
  }

  let data: unknown;
  try {
    data = text === '' ? undefined : JSON.parse(text);
  } catch {
    throw new ApiError(502, 'INTERNAL', 'PlaySlot is not answering properly. Try again in a minute.');
  }
  if (response.ok) return data as T;

  const problem = (data ?? {}) as { code?: string; message?: string; fields?: Record<string, string> };
  throw new ApiError(
    response.status,
    problem.code ?? 'INTERNAL',
    problem.message ?? 'Something went wrong on our side. Try again in a minute.',
    problem.fields,
  );
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(name, String(value));
  }
  const text = search.toString();
  return text && `?${text}`;
}

export type VenueFilters = { q?: string; sport?: string; city?: string; page?: number };
export type AdminBookingFilters = { venueId?: string; date?: string; status?: string; q?: string; page?: number };

export const api = {
  me: (signal?: AbortSignal) => request<{ user: User | null }>('/auth/me', { signal }),
  login: (body: { email: string; password: string }) =>
    request<{ user: User }>('/auth/login', { method: 'POST', body }),
  register: (body: { name: string; email: string; phone: string; password: string }) =>
    request<{ user: User }>('/auth/register', { method: 'POST', body }),
  guest: (body: { name: string; email: string; phone: string }) =>
    request<{ user: User }>('/auth/guest', { method: 'POST', body }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),

  venues: (filters: VenueFilters, signal?: AbortSignal) =>
    request<Page<VenueCard>>(`/venues${query(filters)}`, { signal }),
  venueFilters: (signal?: AbortSignal) => request<{ sports: Sport[]; cities: string[] }>('/venues/filters', { signal }),
  venue: (id: string, signal?: AbortSignal) => request<Venue>(`/venues/${encodeURIComponent(id)}`, { signal }),
  availability: (venueId: string, date: string, signal?: AbortSignal) =>
    request<Availability>(`/venues/${encodeURIComponent(venueId)}/availability${query({ date })}`, { signal }),

  book: (body: NewBooking, idempotencyKey: string) =>
    request<Booking>('/bookings', { method: 'POST', body, headers: { 'Idempotency-Key': idempotencyKey } }),
  bookings: (scope: BookingScope, page: number, signal?: AbortSignal) =>
    request<Page<Booking>>(`/bookings${query({ scope, page })}`, { signal }),
  cancelBooking: (id: string) => request<Booking>(`/bookings/${id}/cancel`, { method: 'POST' }),

  admin: {
    venues: (filters: { q?: string; page?: number; pageSize?: number }, signal?: AbortSignal) =>
      request<Page<AdminVenueRow>>(`/admin/venues${query(filters)}`, { signal }),
    venue: (id: string, signal?: AbortSignal) =>
      request<AdminVenue>(`/admin/venues/${encodeURIComponent(id)}`, { signal }),
    createVenue: (body: VenueInput) => request<AdminVenue>('/admin/venues', { method: 'POST', body }),
    updateVenue: (id: string, body: VenueInput) => request<AdminVenue>(`/admin/venues/${id}`, { method: 'PUT', body }),
    createCourt: (venueId: string, body: CourtInput) =>
      request<AdminCourt>(`/admin/venues/${venueId}/courts`, { method: 'POST', body }),
    updateCourt: (id: string, body: CourtInput) => request<AdminCourt>(`/admin/courts/${id}`, { method: 'PUT', body }),
    availability: (venueId: string, date: string, signal?: AbortSignal) =>
      request<AdminAvailability>(`/admin/venues/${encodeURIComponent(venueId)}/availability${query({ date })}`, {
        signal,
      }),
    saveDateHours: (courtId: string, body: DateHoursInput) =>
      request<void>(`/admin/courts/${courtId}/date-hours`, { method: 'PUT', body }),
    block: (body: NewBlock) => request<{ id: string }>('/admin/blocks', { method: 'POST', body }),
    unblock: (id: string) => request<void>(`/admin/blocks/${id}`, { method: 'DELETE' }),
    bookings: (filters: AdminBookingFilters, signal?: AbortSignal) =>
      request<Page<AdminBooking>>(`/admin/bookings${query(filters)}`, { signal }),
    cancelBooking: (id: string) => request<AdminBooking>(`/admin/bookings/${id}/cancel`, { method: 'POST' }),
  },
};
