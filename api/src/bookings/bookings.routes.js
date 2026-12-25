import { Router } from 'express';
import { signedIn } from '../auth/guards.js';
import { invalid } from '../common/errors.js';
import { idParam, isUuid, parse } from '../common/validation.js';
import { createBookingBody, ownBookingsQuery } from './bookings.schemas.js';
import { cancelOwnBooking, createBooking, getOwnBooking, listOwnBookings } from './bookings.service.js';

export function bookingRoutes(db) {
  const router = Router();
  // Per route and not for the whole router, so that an unknown path stays a 404.
  const guard = signedIn(db);

  router.post('/', guard, async (req, res) => {
    const body = parse(createBookingBody, req.body);
    const key = req.get('idempotency-key');
    if (!isUuid(key)) throw invalid('Idempotency-Key', 'Send an Idempotency-Key header with a UUID.');
    res.status(201).json(await createBooking(db, req.user.id, key, body));
  });

  router.get('/', guard, async (req, res) => {
    res.json(await listOwnBookings(db, req.user.id, parse(ownBookingsQuery, req.query)));
  });

  router.get('/:id', guard, async (req, res) => {
    res.json(await getOwnBooking(db, req.user.id, idParam(req, 'Booking')));
  });

  router.post('/:id/cancel', guard, async (req, res) => {
    res.json(await cancelOwnBooking(db, req.user.id, idParam(req, 'Booking')));
  });

  return router;
}
