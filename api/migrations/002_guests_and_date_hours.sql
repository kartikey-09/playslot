-- A guest is a user without a password, known only by the session cookie of one browser.
ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('GUEST', 'USER', 'ADMIN'));
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_password_check CHECK ((role = 'GUEST') = (password_hash IS NULL));

-- A guest's email is not verified by a password, so it must not reserve the address.
DROP INDEX users_email_key;
CREATE UNIQUE INDEX users_email_key ON users (lower(email)) WHERE role <> 'GUEST';

ALTER TABLE courts DROP CONSTRAINT courts_slot_minutes_check;
ALTER TABLE courts ADD CONSTRAINT courts_slot_minutes_check CHECK (slot_minutes IN (30, 45, 60, 90, 120, 180));

-- Hours for one date. If a court has any row for a date, they replace its weekly hours on that date.
CREATE TABLE court_date_hours (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id    uuid NOT NULL REFERENCES courts (id) ON DELETE CASCADE,
  date        date NOT NULL,
  opens_min   smallint NOT NULL CHECK (opens_min BETWEEN 0 AND 1410 AND opens_min % 30 = 0),
  closes_min  smallint NOT NULL CHECK (closes_min BETWEEN 30 AND 1440 AND closes_min % 30 = 0),
  price_paise integer NOT NULL CHECK (price_paise > 0),
  CHECK (opens_min < closes_min),
  CONSTRAINT court_date_hours_no_overlap EXCLUDE USING gist (
    court_id WITH =, date WITH =, int4range(opens_min, closes_min) WITH &&)
);
