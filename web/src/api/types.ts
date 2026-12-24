/** The types of docs/API.md. Prices are whole paise, instants are UTC, dates and times of day are India time. */
export type Sport =
  'BADMINTON' | 'FOOTBALL' | 'CRICKET' | 'TENNIS' | 'PICKLEBALL' | 'PADEL' | 'BASKETBALL' | 'TABLE_TENNIS';

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };

export type User = { id: string; name: string; email: string; phone: string; role: 'GUEST' | 'USER' | 'ADMIN' };

export type VenueCard = {
  id: string;
  name: string;
  area: string;
  city: string;
  imageUrl: string | null;
  sports: Sport[];
  fromPricePaise: number | null;
  courtCount: number;
};

type Court = { id: string; name: string; sport: Sport; slotMinutes: number };

export type Venue = {
  id: string;
  name: string;
  description: string;
  address: string;
  area: string;
  city: string;
  imageUrl: string | null;
  courts: Court[];
};

export type SlotStatus = 'AVAILABLE' | 'BOOKED' | 'BLOCKED' | 'PAST';
export type Slot = { startAt: string; endAt: string; pricePaise: number; status: SlotStatus };
export type CourtSlots<S extends Slot = Slot> = Court & { slots: S[] };
export type Availability = { date: string; courts: CourtSlots[] };

export type BookingScope = 'upcoming' | 'past' | 'cancelled';
export type BookingStatus = 'CONFIRMED' | 'CANCELLED';
export type Booking = {
  id: string;
  code: string;
  status: BookingStatus;
  startAt: string;
  endAt: string;
  pricePaise: number;
  contactName: string;
  contactPhone: string;
  createdAt: string;
  cancelledAt: string | null;
  canCancel: boolean;
  court: { id: string; name: string; sport: Sport };
  /** A venue that is not active has no public page. */
  venue: { id: string; name: string; address: string; area: string; city: string; active: boolean };
};
export type NewBooking = {
  courtId: string;
  startAt: string;
  expectedPricePaise: number;
  contactName: string;
  contactPhone: string;
};

export type Hours = { weekday: number; opens: string; closes: string; pricePaise: number };
export type CourtInput = { name: string; sport: Sport; slotMinutes: number; active: boolean; hours: Hours[] };
export type AdminCourt = CourtInput & { id: string };
export type VenueInput = {
  name: string;
  description: string;
  address: string;
  area: string;
  city: string;
  imageUrl: string | null;
  active: boolean;
};
export type AdminVenue = VenueInput & { id: string; courts: AdminCourt[] };
export type AdminVenueRow = {
  id: string;
  name: string;
  area: string;
  city: string;
  active: boolean;
  courtCount: number;
};
export type AdminBooking = Booking & { userEmail: string };
export type Reservation = {
  id: string;
  kind: 'BOOKING' | 'BLOCK';
  startAt: string;
  endAt: string;
  code: string | null;
  contactName: string | null;
  contactPhone: string | null;
  reason: string | null;
};
export type AdminSlot = Slot & { reservation: Reservation | null };
/** Hours in force on one date. */
export type DateHours = Omit<Hours, 'weekday'>;
export type AdminCourtDay = CourtSlots<AdminSlot> & { hours: DateHours[]; hasDateHours: boolean };
export type AdminAvailability = { date: string; courts: AdminCourtDay[] };
export type DateHoursInput = { fromDate: string; toDate: string; hours: DateHours[] };
export type NewBlock = { courtId: string; startAt: string; endAt: string; reason: string };
