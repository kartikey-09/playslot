const TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  /** `status` is 0 when no answer arrived. */
  constructor(status, code, message, fields = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** True when the server may have done the work although we got no proper answer. */
export function isUncertain(error) {
  return !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
}

export function hasCode(error, code) {
  return error instanceof ApiError && error.code === code;
}

export async function request(path, { method, body, headers, signal, base = '/api', timeoutMs = TIMEOUT_MS } = {}) {
  const timeout = AbortSignal.timeout(timeoutMs);
  let response;
  let text;
  try {
    response = await fetch(base + path, {
      method,
      cache: 'no-store',
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'NETWORK', 'We could not reach PlaySlot. Check your connection and try again.');
  }

  let data;
  try {
    data = text === '' ? undefined : JSON.parse(text);
  } catch {
    throw new ApiError(502, 'INTERNAL', 'PlaySlot is not answering properly. Try again in a minute.');
  }
  if (response.ok) return data;

  const problem = data ?? {};
  throw new ApiError(
    response.status,
    problem.code ?? 'INTERNAL',
    problem.message ?? 'Something went wrong on our side. Try again in a minute.',
    problem.fields,
  );
}

function query(params) {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(name, String(value));
  }
  const text = search.toString();
  return text && `?${text}`;
}

/** What everybody may read. The server uses the same calls, sent in its own way. */
export const publicReads = (send) => ({
  venues: (filters, signal) => send(`/venues${query(filters)}`, { signal }),
  venueFilters: (signal) => send('/venues/filters', { signal }),
  venue: (id, signal) => send(`/venues/${encodeURIComponent(id)}`, { signal }),
  availability: (venueId, date, signal) =>
    send(`/venues/${encodeURIComponent(venueId)}/availability${query({ date })}`, { signal }),
});

export const api = {
  ...publicReads(request),

  me: (signal) => request('/auth/me', { signal }),
  login: (body) => request('/auth/login', { method: 'POST', body }),
  register: (body) => request('/auth/register', { method: 'POST', body }),
  guest: (body) => request('/auth/guest', { method: 'POST', body }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  book: (body, idempotencyKey) =>
    request('/bookings', { method: 'POST', body, headers: { 'Idempotency-Key': idempotencyKey } }),
  bookings: (scope, page, signal) => request(`/bookings${query({ scope, page })}`, { signal }),
  cancelBooking: (id) => request(`/bookings/${id}/cancel`, { method: 'POST' }),

  admin: {
    venues: (filters, signal) => request(`/admin/venues${query(filters)}`, { signal }),
    venue: (id, signal) => request(`/admin/venues/${encodeURIComponent(id)}`, { signal }),
    createVenue: (body) => request('/admin/venues', { method: 'POST', body }),
    updateVenue: (id, body) => request(`/admin/venues/${id}`, { method: 'PUT', body }),
    createCourt: (venueId, body) => request(`/admin/venues/${venueId}/courts`, { method: 'POST', body }),
    updateCourt: (id, body) => request(`/admin/courts/${id}`, { method: 'PUT', body }),
    availability: (venueId, date, signal) =>
      request(`/admin/venues/${encodeURIComponent(venueId)}/availability${query({ date })}`, {
        signal,
      }),
    saveDateHours: (courtId, body) => request(`/admin/courts/${courtId}/date-hours`, { method: 'PUT', body }),
    block: (body) => request('/admin/blocks', { method: 'POST', body }),
    unblock: (id) => request(`/admin/blocks/${id}`, { method: 'DELETE' }),
    bookings: (filters, signal) => request(`/admin/bookings${query(filters)}`, { signal }),
    cancelBooking: (id) => request(`/admin/bookings/${id}/cancel`, { method: 'POST' }),
  },
};
