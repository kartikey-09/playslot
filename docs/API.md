# API contract

Base path `/api`. JSON bodies only. Field names are camelCase. The web app and API share one origin.

| Type | Format |
|---|---|
| Instant (`startAt`, `endAt`, `createdAt`, `cancelledAt`) | ISO 8601 UTC, `2026-12-24T12:30:00.000Z` |
| Date | `YYYY-MM-DD`, India time |
| Time of day (`opens`, `closes`) | `HH:MM`, India time, multiples of 30 minutes. `24:00` is allowed for `closes` |
| Weekday | 0 Sunday to 6 Saturday |
| Money | whole paise |
| Page | `{ items, total, page, pageSize }`. Query `page` (from 1) and `pageSize` (default 12, max 50) |

## Errors

`{ "code": "SLOT_TAKEN", "message": "text for people", "fields": { "phone": "text" } }`. `fields` only on `VALIDATION`.
Items of `hours` use the keys `hours.0` (the whole window) or `hours.0.opens` (one value). A bad header uses its name.

| Status | Codes |
|---|---|
| 400 | `VALIDATION`, `INVALID_SLOT` (not a real slot, already started, or outside the 90 days) |
| 401 | `UNAUTHENTICATED`, `BAD_CREDENTIALS` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `SLOT_TAKEN`, `PRICE_CHANGED`, `BOOKING_LIMIT`, `NOT_CANCELLABLE`, `EMAIL_TAKEN`, `DUPLICATE_NAME` (court name used twice in a venue) |
| 429 | `RATE_LIMITED` |
| 500, 503 | `INTERNAL` (no internals in the message) |

After `PRICE_CHANGED`, read the availability again to get the new price. Booking an inactive court is `NOT_FOUND`.

## Types

```text
type Sport = 'BADMINTON'|'FOOTBALL'|'CRICKET'|'TENNIS'|'PICKLEBALL'|'PADEL'|'BASKETBALL'|'TABLE_TENNIS';
type User = { id: string; name: string; email: string; phone: string; role: 'GUEST'|'USER'|'ADMIN' };
type VenueCard = { id: string; name: string; area: string; city: string; imageUrl: string|null;
  sports: Sport[]; fromPricePaise: number|null; courtCount: number };
type Venue = { id: string; name: string; description: string; address: string; area: string; city: string;
  imageUrl: string|null; courts: { id: string; name: string; sport: Sport; slotMinutes: number }[] };
type SlotStatus = 'AVAILABLE'|'BOOKED'|'BLOCKED'|'PAST';   // PAST = already started, whatever happened to it
type Slot = { startAt: string; endAt: string; pricePaise: number; status: SlotStatus };
type Availability = { date: string; courts: { id: string; name: string; sport: Sport; slotMinutes: number; slots: Slot[] }[] };
type Booking = { id: string; code: string; status: 'CONFIRMED'|'CANCELLED'; startAt: string; endAt: string;
  pricePaise: number; contactName: string; contactPhone: string; createdAt: string; cancelledAt: string|null;
  canCancel: boolean; court: { id: string; name: string; sport: Sport };
  venue: { id: string; name: string; address: string; area: string; city: string;
    active: boolean } };   // false: the venue page no longer exists for players
type Hours = { weekday: number; opens: string; closes: string; pricePaise: number };
type AdminCourt = { id: string; name: string; sport: Sport; slotMinutes: number; active: boolean; hours: Hours[] };
type AdminVenue = { id: string; name: string; description: string; address: string; area: string; city: string;
  imageUrl: string|null; active: boolean; courts: AdminCourt[] };
type DateHours = { opens: string; closes: string; pricePaise: number };
type AdminBooking = Booking & { userEmail: string };   // the email the booking was made with
type AdminSlot = Slot & { reservation: null | { id: string; kind: 'BOOKING'|'BLOCK'; startAt: string; endAt: string;
  code: string|null; contactName: string|null; contactPhone: string|null; reason: string|null } };
```

## Public

| Method and path | Body or query | Answer |
|---|---|---|
| `GET /health` | | 200 `{status:"ok"}`, or 503 when the database is down |
| `GET /venues` | `q` (every word must appear in the name, address, area, city or a sport of the venue), `sport`, `city`, page | Page of `VenueCard`. Only active venues with at least one active court. Sorted by name. With `sport`, `fromPricePaise` is the lowest price for that sport |
| `GET /venues/filters` | | `{ sports: Sport[], cities: string[] }` present in active venues |
| `GET /venues/:id` | | `Venue`, active courts only |
| `GET /venues/:id/availability` | `date` (today to today + 89) | `Availability`, active courts only |
| `POST /auth/register` | `{name, email, phone, password}` | 201 `{user}`, sets cookie |
| `POST /auth/login` | `{email, password}` | 200 `{user}`, sets cookie |
| `POST /auth/guest` | `{name, email, phone}` | 200 `{user}` with role `GUEST`, sets a 180 day cookie. If the caller is already a guest, updates that guest, keeps the session and renews it for 180 days. `VALIDATION` rules as for register. `FORBIDDEN` for a signed-in player or admin |
| `POST /auth/logout` | | 204 |
| `GET /auth/me` | | 200 `{user: User|null}` |

Limits: name 2-80 characters, password 8-128, email at most 254. Phone is an Indian mobile number: accepts optional
`+91` or `0`, spaces and dashes; stored and returned as `+91XXXXXXXXXX`; first digit 6-9.

**From guest to account.** `register` with a guest session turns that guest into the account. `login` with a guest
session moves the guest's bookings to the account and removes the guest. Both replace the session. A guest cannot log in
with a password, and a guest's email never blocks a registration.

## Signed in, or guest

| Method and path | Body or query | Answer |
|---|---|---|
| `POST /bookings` | `{courtId, startAt, expectedPricePaise, contactName, contactPhone}`, header `Idempotency-Key: <uuid>` (required) | 201 `Booking`. A repeat of the same key returns the same booking |
| `GET /bookings` | `scope=upcoming|past|cancelled`, page | Page of own `Booking`. Upcoming = confirmed and not ended, soonest first. Others newest first |
| `GET /bookings/:id` | | own `Booking`, otherwise 404 |
| `POST /bookings/:id/cancel` | | 200 `Booking`. `NOT_CANCELLABLE` if started or already cancelled |

## Admin (role `ADMIN`)

| Method and path | Body or query | Answer |
|---|---|---|
| `GET /admin/venues` | `q`, page | Page of `{id, name, area, city, active, courtCount}` |
| `POST /admin/venues` | `{name, description, address, area, city, imageUrl, active}` | 201 `AdminVenue` |
| `GET /admin/venues/:id` | | `AdminVenue`, inactive courts included |
| `PUT /admin/venues/:id` | same as create | `AdminVenue` |
| `POST /admin/venues/:id/courts` | `{name, sport, slotMinutes, active, hours: Hours[]}` | 201 `AdminCourt` |
| `PUT /admin/courts/:id` | same as create; `hours` replaces the old list | `AdminCourt` |
| `GET /admin/venues/:id/availability` | `date` | As `Availability` with `AdminSlot`, active courts only. Each court also has `hours: DateHours[]` (the hours in force that day) and `hasDateHours: boolean`. If a slot overlaps several reservations after an hours edit, a booking is shown before a block |
| `PUT /admin/courts/:id/date-hours` | `{fromDate, toDate, hours: DateHours[]}`; both dates inside the 90 days | 204. Replaces the special hours on every date of the range. An empty list returns those dates to the weekly hours. Bookings stay. Validation of `hours` as for weekly hours |
| `POST /admin/blocks` | `{courtId, startAt, endAt, reason}`; same day, whole quarter hours, `endAt` in the future, inside the 90 days | 201 `{id, courtId, startAt, endAt, reason}`, or `SLOT_TAKEN` |
| `DELETE /admin/blocks/:id` | | 204. 404 if it is not an active block |
| `GET /admin/bookings` | `venueId`, `date`, `status`, `q` (code, contact name, phone, email), page | Page of `AdminBooking`, newest start first |
| `POST /admin/bookings/:id/cancel` | | 200 `AdminBooking` |

`imageUrl` is `null` or an `https://` URL. `slotMinutes` is 30, 45, 60, 90, 120 or 180. Overlapping hours on one weekday, or a window shorter than one slot, are `VALIDATION`.
