CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  name          text NOT NULL,
  phone         text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expiry_idx ON sessions (expires_at);

CREATE TABLE venues (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  address     text NOT NULL,
  area        text NOT NULL,
  city        text NOT NULL,
  image_url   text,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX venues_city_idx ON venues (lower(city)) WHERE active;

CREATE TABLE courts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id     uuid NOT NULL REFERENCES venues (id),
  name         text NOT NULL,
  sport        text NOT NULL CHECK (sport IN ('BADMINTON', 'FOOTBALL', 'CRICKET', 'TENNIS', 'PICKLEBALL',
                                              'PADEL', 'BASKETBALL', 'TABLE_TENNIS')),
  slot_minutes smallint NOT NULL CHECK (slot_minutes IN (30, 60, 90, 120)),
  active       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (venue_id, name)
);

-- Minutes after midnight, India time. 1440 is the end of the day. Weekday: 0 is Sunday.
CREATE TABLE court_hours (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id    uuid NOT NULL REFERENCES courts (id) ON DELETE CASCADE,
  weekday     smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  opens_min   smallint NOT NULL CHECK (opens_min BETWEEN 0 AND 1410 AND opens_min % 30 = 0),
  closes_min  smallint NOT NULL CHECK (closes_min BETWEEN 30 AND 1440 AND closes_min % 30 = 0),
  price_paise integer NOT NULL CHECK (price_paise > 0),
  CHECK (opens_min < closes_min),
  CONSTRAINT court_hours_no_overlap EXCLUDE USING gist (
    court_id WITH =, weekday WITH =, int4range(opens_min, closes_min) WITH &&)
);

-- Bookings and admin blocks share this table so that one constraint guards every way of taking a court.
CREATE TABLE reservations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind            text NOT NULL CHECK (kind IN ('BOOKING', 'BLOCK')),
  status          text NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED', 'CANCELLED')),
  court_id        uuid NOT NULL REFERENCES courts (id),
  start_at        timestamptz NOT NULL,
  end_at          timestamptz NOT NULL,
  created_by      uuid NOT NULL REFERENCES users (id),
  code            text UNIQUE,
  contact_name    text,
  contact_phone   text,
  price_paise     integer,
  block_reason    text,
  idempotency_key uuid,
  created_at      timestamptz NOT NULL DEFAULT now(),
  cancelled_at    timestamptz,
  cancelled_by    uuid REFERENCES users (id),
  CHECK (start_at < end_at),
  CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL)),
  CHECK (kind = 'BLOCK' OR (code IS NOT NULL AND contact_name IS NOT NULL
                            AND contact_phone IS NOT NULL AND price_paise IS NOT NULL)),
  UNIQUE (created_by, idempotency_key),
  CONSTRAINT reservations_no_overlap EXCLUDE USING gist (
    court_id WITH =, tstzrange(start_at, end_at) WITH &&) WHERE (status = 'CONFIRMED')
);
CREATE INDEX reservations_owner_idx ON reservations (created_by, start_at) WHERE kind = 'BOOKING';
CREATE INDEX reservations_start_idx ON reservations (start_at) WHERE kind = 'BOOKING';
