# PlaySlot

A sports venue booking app. Players find a venue, see the free slots for a date, book one and cancel it later.
Booking needs no account. Admins manage venues, courts, hours, prices and blocked slots, and see every booking.

**Live demo: https://playslot-6xy7.onrender.com**. It sleeps when nobody uses it, so the first visit can take a minute.
The accounts below work there. The passwords are in the mail.

## Demo videos

**[Watch the full demo](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/00-full-demo.mp4)** (7:13), or one feature at a time. Subtitles explain each step; there is no
sound. All files are in [`docs/videos`](docs/videos).

| Feature | What it shows | Length |
|---|---|---|
| [1. Venue discovery](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/01-venue-discovery.mp4) | The venue list, search, and the sport and city filters | 0:27 |
| [2. Venue details](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/02-details.mp4) | Choosing a date and seeing its slots and prices | 0:33 |
| [3. Booking](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/03-booking.mp4) | Booking as a guest. A wrong phone number is refused first | 0:36 |
| [4. Booking availability](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/04-availability.mp4) | A booked slot is closed to others, also when two people book it at the same time | 0:38 |
| [5. My bookings](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/05-my-bookings.mp4) | Seeing and cancelling a booking, which frees the slot | 0:39 |
| [6a. Admin: access](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/06a-admin-access.mp4) | A player is kept out, the admin gets in | 0:43 |
| [6b. Admin: venues](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/06b-admin-venue.mp4) | Adding a venue with a court, hours and price, then editing it | 0:46 |
| [6c. Admin: slots](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/06c-admin-slots.mp4) | Blocking and unblocking slots | 0:44 |
| [6d. Admin: special hours](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/06d-admin-special-hours.mp4) | Other hours and prices for one date | 0:41 |
| [6e. Admin: bookings](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/06e-admin-bookings.mp4) | Searching and filtering all bookings | 0:22 |
| [7. Phone and tablet](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/07-usability.mp4) | The same app on both, with a booking made on the phone | 0:37 |
| [8. Guest to account](https://cdn.jsdelivr.net/gh/kartikey-09/playslot@main/docs/videos/08-guest-to-account.mp4) | Making an account without losing the booking | 0:22 |

## Tech stack

| Area | Used |
|---|---|
| Frontend | **Next.js** 16 with **React** 19, custom CSS |
| Backend | **Node.js** 24 with **Express** 5 |
| Database | **PostgreSQL** 17 |
| Tests and tools | Node test runner, Vitest, Playwright, ESLint, Docker, GitHub Actions |

## Run it

You need only Docker.

```bash
docker compose up --build --wait
```

Open http://localhost:3000. The database, demo venues and accounts are created by themselves.

| Demo account | Email | Password |
|---|---|---|
| Admin | `admin@playslot.test` | Check the password in the mail |
| Player | `player@playslot.test` | Check the password in the mail |

`docker compose down` stops the app and keeps the data. `docker compose down -v` also deletes the data.
If port 3000 is in use, copy `.env.example` to `.env` and change `APP_PORT`.

## Test it

This also needs only Docker, and does not touch a running app. The first run downloads a browser and takes several minutes.

```bash
./test.sh
```

It runs the API tests on a real PostgreSQL, the web tests, and the browser tests at desktop and phone size.
On Windows, run it in Git Bash or WSL.

## How double booking is prevented

Bookings and admin blocks are rows in one table, `reservations`. PostgreSQL itself refuses two confirmed rows that
overlap on the same court:

```sql
EXCLUDE USING gist (court_id WITH =, tstzrange(start_at, end_at) WITH &&) WHERE (status = 'CONFIRMED')
```

When several players book one slot at the same moment, one succeeds and the others are told that the slot was just taken.
A test sends 25 bookings for one slot at once and expects exactly one to succeed.

## Project layout

| Folder | What is inside |
|---|---|
| `api/src` | The Express API, one folder per feature: `auth`, `venues`, `bookings`, `admin` |
| `api/migrations` | Database schema, applied when the app starts |
| `web/app` | The Next.js routes. Each file is short and uses the parts in `web/src` |
| `web/src` | The React parts, one folder per feature, with shared parts in `ui` and `lib` |
| `e2e` | Browser tests |

## Documents

| Document | What it answers |
|---|---|
| [Checklist](docs/CHECKLIST.md) | Every point of the assignment and the bonus list: what was done and how to check it |
| [Requirements](docs/PRD.md) | What the app does, its rules, and the decisions behind them |
| [Architecture](docs/ARCHITECTURE.md) | How Express, Next.js and PostgreSQL fit together |
| [API contract](docs/API.md) | Every route, field and error code |
| [Development](docs/DEVELOP.md) | Working on the code without Docker |
| [Deploy](docs/DEPLOY.md) | The live demo, and any other host |

## Known limits

- Payment happens at the venue. There is no online payment, email or SMS, and so no password reset.
- If two admins edit the same venue at the same time, the last save wins.
- A guest sees their bookings only in the browser they used. If its cookies are cleared, only an admin can cancel them.
- The limit of 10 upcoming bookings counts per guest or account, and phone numbers are not verified.
- Rate limits are counted in each running copy. With several copies, move the counters to a shared store such as Redis.
