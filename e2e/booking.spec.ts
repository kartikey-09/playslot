import { randomUUID } from 'node:crypto';
import { expect, request, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { ADMIN, ADMIN_SESSION } from './admin-session';


type TestVenue = { id: string; name: string; city: string; courtId: string };
let admin: APIRequestContext;
let venue: TestVenue;

const newId = () => randomUUID().slice(0, 8);
const newPlayer = () => ({
  name: 'Asha Rao',
  email: `asha-${newId()}@playslot.test`,
  phone: '9876543210',
  password: 'court-side-42',
});
const inDays = (days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() + days * 86_400_000);

async function json(response: Awaited<ReturnType<APIRequestContext['post']>>) {
  expect(response.ok(), await response.text()).toBe(true);
  return response.json();
}

/** Every test gets its own venue, so tests can run at the same time and again and again. */
test.beforeEach(async ({ baseURL }) => {
  admin = await request.newContext({ baseURL, storageState: ADMIN_SESSION });
  const id = newId();
  const details = { name: `Test Arena ${id}`, city: `City ${id}` };
  const created = await json(
    await admin.post('/api/admin/venues', {
      data: { ...details, description: '', address: '1 Test Road', area: 'Test Area', imageUrl: null, active: true },
    }),
  );
  const court = await json(
    await admin.post(`/api/admin/venues/${created.id}/courts`, {
      data: {
        name: 'Court 1',
        sport: 'BADMINTON',
        slotMinutes: 60,
        active: true,
        hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens: '06:00', closes: '10:00', pricePaise: 45000 })),
      },
    }),
  );
  venue = { id: created.id, courtId: court.id, ...details };
});

test.afterEach(async () => {
  if (venue) await hideVenue(venue.id);
  await admin.dispose();
});

async function hideVenue(id: string) {
  const { name, description, address, area, city, imageUrl } = await json(await admin.get(`/api/admin/venues/${id}`));
  await json(
    await admin.put(`/api/admin/venues/${id}`, { data: { name, description, address, area, city, imageUrl, active: false } }),
  );
}

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `sideways scroll on ${page.url()}`).toBeLessThanOrEqual(0);
}

const court = (page: Page, name = 'Court 1') => page.getByRole('region', { name });
const slotAt = (scope: Page | Locator, start: string) =>
  scope.getByRole('listitem').filter({ hasText: new RegExp(`^\\s*${start}\\s`) });

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

test('a new player finds a venue, books a slot, then cancels it', async ({ page }) => {
  const player = newPlayer();

  await page.goto('/');
  await expectNoSidewaysScroll(page);
  await page.getByLabel('Search venues').fill(venue.name);
  await expect(page.getByText('1 venue', { exact: true })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('₹450');
  await page.getByRole('link', { name: venue.name }).click();

  await page.getByRole('navigation', { name: 'Choose a date' }).getByRole('link').nth(2).click();
  await expect(page).toHaveURL(new RegExp(`date=${inDays(2)}`));
  await expect(slotAt(court(page), '7:00')).toContainText('Available');
  await expectNoSidewaysScroll(page);
  await slotAt(court(page), '7:00').locator('a, button').click();

  // Signed out: the player makes an account and comes back to the same slot.
  await page.getByRole('dialog').getByRole('link', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Name').fill(player.name);
  await page.getByLabel('Email').fill(player.email);
  await page.getByLabel('Mobile number').fill(player.phone);
  await page.getByLabel('Password').fill(player.password);
  await expectNoSidewaysScroll(page);
  await page.getByRole('main').getByRole('button').click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Book this slot');
  await expect(dialog).toContainText('7:00');
  await expect(dialog.getByLabel('Name')).toHaveValue(player.name);
  await dialog.getByRole('button', { name: 'Book slot' }).click();
  await expect(dialog).toContainText('Your slot is booked');
  const code = (await dialog.textContent())!.match(/PS-[A-Z0-9]{8}/)![0];

  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(slotAt(court(page), '7:00')).toContainText('Booked');

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My bookings' }).click();
  await expect(page.getByRole('main')).toContainText(code);
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText(`Booking ${code} is cancelled`)).toBeVisible();

  await page.goto(`/venues/${venue.id}?date=${inDays(2)}`);
  await expect(slotAt(court(page), '7:00')).toContainText('Available');
});

test('a guest books without an account, and keeps the booking after making one', async ({ page }) => {
  const guest = newPlayer();
  await page.goto(`/venues/${venue.id}?date=${inDays(60)}`);
  await expect(court(page)).toContainText('4 of 4 slots open');
  await slotAt(court(page), '9:00').locator('a, button').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(guest.name);
  await dialog.getByLabel('Mobile number').fill(guest.phone);
  await dialog.getByLabel('Email').fill(guest.email);
  await dialog.getByRole('button', { name: 'Book slot' }).click();
  await expect(dialog).toContainText('Your slot is booked');
  const code = (await dialog.textContent())!.match(/PS-[A-Z0-9]{8}/)![0];

  await page.goto('/bookings');
  await expect(page.getByRole('main')).toContainText(code);
  await expect(page.getByRole('main')).toContainText('kept in this browser only');
  await expectNoSidewaysScroll(page);

  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page.getByLabel('Email')).toHaveValue(guest.email);
  await page.getByLabel('Password').fill(guest.password);
  await page.getByRole('main').getByRole('button').click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await page.goto('/bookings');
  await expect(page.getByRole('main')).toContainText(code);
  await expect(page.getByRole('main')).not.toContainText('kept in this browser only');
});

test('special hours replace the weekly hours on that date only', async ({ page, browser, baseURL }) => {
  const adminContext = await browser.newContext({ baseURL, storageState: ADMIN_SESSION });
  const adminPage = await adminContext.newPage();
  await adminPage.goto(`/admin/venues/${venue.id}/slots?date=${inDays(4)}`);
  await court(adminPage).getByRole('button', { name: 'Special hours' }).click();
  const dialog = adminPage.getByRole('dialog');
  await dialog.getByLabel('Opens').selectOption('20:00');
  await dialog.getByLabel('Closes').selectOption('22:00');
  await dialog.getByLabel('₹ per slot').fill('999');
  await dialog.getByRole('button', { name: 'Save special hours' }).click();
  await expect(court(adminPage)).toContainText('2 of 2 slots open');

  await page.goto(`/venues/${venue.id}?date=${inDays(4)}`);
  await expect(slotAt(court(page), '8:00')).toContainText('₹999');
  await expect(court(page)).toContainText('2 of 2 slots open');
  await page.goto(`/venues/${venue.id}?date=${inDays(5)}`);
  await expect(court(page)).toContainText('4 of 4 slots open');

  await court(adminPage).getByRole('button', { name: 'Use weekly hours again' }).click();
  await dialog.getByRole('button', { name: 'Use weekly hours again' }).click();
  await expect(court(adminPage)).toContainText('4 of 4 slots open');
  await adminContext.close();
});

test('a slot taken by someone else a moment earlier is refused with a clear message', async ({ page, baseURL }) => {
  const player = newPlayer();
  await page.request.post('/api/auth/register', { data: player });
  const date = inDays(3);
  await page.goto(`/venues/${venue.id}?date=${date}`);
  await slotAt(court(page), '8:00').locator('a, button').click();
  await expect(page.getByRole('dialog')).toContainText('Book this slot');

  const rival = await request.newContext({ baseURL });
  await json(await rival.post('/api/auth/register', { data: newPlayer() }));
  await json(
    await rival.post('/api/bookings', {
      headers: { 'Idempotency-Key': randomUUID() },
      data: {
        courtId: venue.courtId,
        startAt: new Date(`${date}T08:00:00+05:30`).toISOString(),
        expectedPricePaise: 45000,
        contactName: 'Rival',
        contactPhone: '9876500000',
      },
    }),
  );
  await rival.dispose();

  await page.getByRole('dialog').getByRole('button', { name: 'Book slot' }).click();
  await expect(page.getByRole('dialog')).toContainText('This slot is gone');
  await page.getByRole('button', { name: 'Choose another slot' }).click();
  await expect(slotAt(court(page), '8:00')).toContainText('Booked');
});

test('an admin adds a venue and court, blocks a slot, and sees who booked', async ({ page, browser, baseURL }) => {
  const name = `New Arena ${newId()}`;
  await signIn(page, ADMIN);

  await page.goto('/admin/venues/new');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Address').fill('2 Test Road');
  await page.getByLabel('Area').fill('Indiranagar');
  await page.getByLabel('City').fill('Bengaluru');
  await page.getByRole('main').getByRole('button', { name: /venue/i }).click();
  await expect(page).toHaveURL(/\/admin\/venues\/[0-9a-f-]{36}/);
  const id = page.url().match(/[0-9a-f-]{36}/)![0];

  try {
    // The page may open the form for the first court by itself.
    const courtName = page.getByLabel('Court name');
    const addCourt = page.getByRole('button', { name: 'Add court', exact: true });
    await expect(courtName.or(addCourt).first()).toBeVisible();
    if (!(await courtName.isVisible())) await addCourt.click();
    await courtName.fill('Turf A');
    await page.getByLabel('Sport').selectOption('FOOTBALL');
    const monday = page.getByRole('group', { name: 'Monday', exact: true });
    if (!(await monday.getByLabel('Opens').isVisible())) await monday.getByRole('button', { name: 'Add hours' }).click();
    await monday.getByLabel('Opens').selectOption('18:00');
    await monday.getByLabel('Closes').selectOption('24:00');
    await monday.getByLabel('₹ per slot').fill('1200.50');
    await monday.getByRole('button', { name: 'to every day' }).click();
    await expectNoSidewaysScroll(page);
    await page.getByRole('button', { name: 'Save court' }).click();
    await expect(page.getByText('Turf A is saved')).toBeVisible();

    await page.goto(`/admin/venues/${id}/slots?date=${inDays(2)}`);
    await slotAt(court(page, 'Turf A'), '6:00').getByRole('button').click();
    await page.getByRole('button', { name: 'Block slots' }).click();
    await page.getByRole('dialog').getByLabel('Reason').fill('Maintenance');
    await page.getByRole('dialog').getByRole('button', { name: 'Block slots' }).click();
    await expect(slotAt(court(page, 'Turf A'), '6:00')).toContainText('Maintenance');
    await expectNoSidewaysScroll(page);

    const player = newPlayer();
    const playerContext = await browser.newContext({ baseURL });
    const playerPage = await playerContext.newPage();
    await playerPage.request.post('/api/auth/register', { data: player });
    await playerPage.goto(`/venues/${id}?date=${inDays(2)}`);
    const turf = court(playerPage, 'Turf A');
    await expect(slotAt(turf, '6:00')).toContainText('Closed');
    await expect(turf).not.toContainText('Maintenance');
    // The last slot of the day ends at midnight.
    await slotAt(turf, '11:00').locator('a, button').click();
    await playerPage.getByRole('dialog').getByRole('button', { name: 'Book slot' }).click();
    await expect(playerPage.getByRole('dialog')).toContainText('Your slot is booked');
    await expect(playerPage.getByRole('dialog')).toContainText('₹1,200.50');
    await playerPage.goto('/admin/bookings');
    await expect(playerPage.getByText(player.email)).toHaveCount(0);
    await playerContext.close();

    // The note about booked slots belongs only to a selection that contains some.
    await page.goto(`/admin/venues/${id}/slots?date=${inDays(2)}`);
    await slotAt(court(page, 'Turf A'), '7:00').getByRole('button').click();
    await page.getByRole('button', { name: 'Block slots' }).click();
    await expect(page.getByRole('dialog')).toContainText('7:00');
    await expect(page.getByRole('dialog')).not.toContainText('booked slot');
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Block whole day' }).click();
    await expect(page.getByRole('dialog')).toContainText('One booked slot stays as booked');

    await page.goto(`/admin/bookings?venueId=${id}`);
    await expect(page.getByRole('main')).toContainText(player.email);
    await expectNoSidewaysScroll(page);
  } finally {
    await hideVenue(id);
  }
});
