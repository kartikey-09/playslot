-- A guest can give another email for the next booking, so each booking keeps its own.
ALTER TABLE reservations ADD COLUMN contact_email text;
UPDATE reservations r SET contact_email = u.email FROM users u WHERE u.id = r.created_by AND r.kind = 'BOOKING';
ALTER TABLE reservations ADD CONSTRAINT reservations_email_check CHECK (kind = 'BLOCK' OR contact_email IS NOT NULL);
