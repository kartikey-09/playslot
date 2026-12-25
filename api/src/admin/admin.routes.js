import { Router } from 'express';
import { adminOnly, signedIn } from '../auth/guards.js';
import { adminBookingsQuery } from '../bookings/bookings.schemas.js';
import { cancelAnyBooking, listAllBookings } from '../bookings/bookings.service.js';
import { idParam, parse } from '../common/validation.js';
import { toHoursText } from '../venues/hours.js';
import { dayQuery } from '../venues/venues.schemas.js';
import { courtDays } from '../venues/venues.service.js';
import { adminVenuesQuery, blockBody, courtBody, dateHoursRangeBody, venueBody } from './admin.schemas.js';
import {
  createCourt, createVenue, getAdminVenue, listAdminVenues, setDateHours, updateCourt, updateVenue,
} from './admin-venues.service.js';
import { createBlock, removeBlock } from './blocks.service.js';

export function adminRoutes(db) {
  const router = Router();
  // Per route and not for the whole router, so that an unknown path stays a 404.
  const guard = [signedIn(db), adminOnly];

  router.get('/venues', guard, async (req, res) => {
    res.json(await listAdminVenues(db, parse(adminVenuesQuery, req.query)));
  });

  router.post('/venues', guard, async (req, res) => {
    res.status(201).json(await createVenue(db, parse(venueBody, req.body)));
  });

  router.get('/venues/:id', guard, async (req, res) => {
    res.json(await getAdminVenue(db, idParam(req, 'Venue')));
  });

  router.put('/venues/:id', guard, async (req, res) => {
    res.json(await updateVenue(db, idParam(req, 'Venue'), parse(venueBody, req.body)));
  });

  router.post('/venues/:id/courts', guard, async (req, res) => {
    res.status(201).json(await createCourt(db, idParam(req, 'Venue'), parse(courtBody, req.body)));
  });

  router.put('/courts/:id', guard, async (req, res) => {
    res.json(await updateCourt(db, idParam(req, 'Court'), parse(courtBody, req.body)));
  });

  router.get('/venues/:id/availability', guard, async (req, res) => {
    const id = idParam(req, 'Venue');
    const { date } = parse(dayQuery, req.query);
    const courts = await courtDays(db, id, date, true);
    res.json({ date, courts: courts.map((court) => ({ ...court, hours: court.hours.map(toHoursText) })) });
  });

  router.put('/courts/:id/date-hours', guard, async (req, res) => {
    await setDateHours(db, idParam(req, 'Court'), parse(dateHoursRangeBody, req.body));
    res.status(204).end();
  });

  router.post('/blocks', guard, async (req, res) => {
    res.status(201).json(await createBlock(db, req.user.id, parse(blockBody, req.body)));
  });

  router.delete('/blocks/:id', guard, async (req, res) => {
    await removeBlock(db, idParam(req, 'Block'), req.user.id);
    res.status(204).end();
  });

  router.get('/bookings', guard, async (req, res) => {
    res.json(await listAllBookings(db, parse(adminBookingsQuery, req.query)));
  });

  router.post('/bookings/:id/cancel', guard, async (req, res) => {
    res.json(await cancelAnyBooking(db, req.user.id, idParam(req, 'Booking')));
  });

  return router;
}
