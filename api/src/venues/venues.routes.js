import { Router } from 'express';
import { idParam, parse } from '../common/validation.js';
import { dayQuery, venueQuery } from './venues.schemas.js';
import { courtDays, getVenue, listVenues, venueFilters } from './venues.service.js';

export function venueRoutes(db) {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json(await listVenues(db, parse(venueQuery, req.query)));
  });

  router.get('/filters', async (_req, res) => {
    res.json(await venueFilters(db));
  });

  router.get('/:id', async (req, res) => {
    res.json(await getVenue(db, idParam(req, 'Venue')));
  });

  router.get('/:id/availability', async (req, res) => {
    const id = idParam(req, 'Venue');
    const { date } = parse(dayQuery, req.query);
    const courts = await courtDays(db, id, date, false);
    // Only an admin may see the hours and who reserved a slot.
    const open = courts.map(({ hours: _hours, hasDateHours: _hasDateHours, ...court }) => ({
      ...court,
      slots: court.slots.map(({ reservation: _reservation, ...slot }) => slot),
    }));
    res.json({ date, courts: open });
  });

  return router;
}
