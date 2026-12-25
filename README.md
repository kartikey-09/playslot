# PlaySlot

A sports venue booking app. Players find a venue, see the free slots for a date, book one and cancel it later.
Booking needs no account: a guest gives a name, phone and email, and can make an account later without losing bookings.
Admins manage venues, courts, weekly and special hours, prices and blocked slots, and see every booking.

## Tech stack

| Area | Used |
|---|---|
| Frontend | **Next.js** 16 with **React** 19 |
| Backend | **Node.js** 24 with **Express** 5 |
| Database | **PostgreSQL** 17 |
| Styling | Custom CSS |
| Language | JavaScript |
| Tests and tools | Node test runner, Vitest, Playwright, ESLint, Docker, GitHub Actions |

One Docker image and one port serve everything. Express answers `/api` and hands every other path to Next.js.
[How the parts fit together](docs/ARCHITECTURE.md).

## Run it

You need Docker with Compose.

```bash
cp .env.example .env
docker compose up --build --wait
```

Open http://localhost:3000. If port 3000 is in use, change `APP_PORT` in `.env`.

| Demo account | Email | Password |
|---|---|---|
| Admin | `admin@playslot.test` | `play-slot-admin` |
| Player | `player@playslot.test` | `play-slot-demo` |

After changing `.env`, run `docker compose up -d` to apply it. `docker compose down` stops the app and keeps the data. `docker compose down -v` also deletes the data.

## How double booking is prevented

Bookings and admin blocks are rows in one table, `reservations`. PostgreSQL itself refuses two confirmed rows that
overlap on the same court:

```sql
EXCLUDE USING gist (court_id WITH =, tstzrange(start_at, end_at) WITH &&) WHERE (status = 'CONFIRMED')
```

When several players book one slot at the same moment, one succeeds and the others are told that the slot was just taken.
A test sends 25 bookings for one slot at once and expects exactly one to succeed.

Free slots are not stored. They are worked out from each court's weekly hours, or its special hours for that
date, so changing the hours never leaves old slots behind.

## Project layout

| Folder | What is inside |
|---|---|
| `api/src` | One folder per feature: `auth`, `venues`, `bookings`, `admin`. The slot rules are in `venues/slots.js` |
| `api/migrations` | Database schema, applied when the app starts |
| `web/app` | The Next.js routes. Each file is short and uses the parts in `web/src` |
| `web/src` | One folder per feature, with shared parts in `ui` and `lib` |
| `e2e` | Browser tests at desktop and phone size |
| `docs` | [Requirements and decisions](docs/PRD.md), [API contract](docs/API.md), [architecture](docs/ARCHITECTURE.md) |

## Develop

You need Node 24 and a PostgreSQL 17 for development and tests:

```bash
docker run -d --name playslot-dev-pg -p 127.0.0.1:5450:5432 \
  -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=playslot_test postgres:17
docker exec playslot-dev-pg sh -c 'until pg_isready -qh 127.0.0.1; do sleep 1; done; createdb -U postgres playslot'
```

API on port 3100:

```bash
cd api && npm ci
DATABASE_URL=postgres://postgres:dev@127.0.0.1:5450/playslot PORT=3100 SEED_DEMO=true \
  ADMIN_EMAIL=admin@playslot.test ADMIN_PASSWORD=play-slot-admin npm run dev
```

Web app on http://localhost:5180, in a second terminal:

```bash
cd web && npm ci && npm run dev
```

## Test

| What | Command |
|---|---|
| API, on a real PostgreSQL | `cd api && npm test` |
| Web logic | `cd web && npm test` |
| Browser tests against the running Docker app (needs Chrome) | `cd e2e && npm ci && npm test` |

`npm run lint` checks the code in `api` and `web`.

Set `BASE_URL` for the browser tests if the app is not on port 3000. They create venues named "Test Arena" or
"New Arena" and hide them again afterwards. Wait a minute before you run them again: the app allows 300
requests a minute from one address, and one run uses about 180.

## Deploy

### Live demo on Render

`render.yaml` describes the app and its database for [Render](https://render.com). After a push to `main`, GitHub Actions
runs all tests, and Render deploys only if they pass.

1. Open https://dashboard.render.com/blueprint/new?repo=https://github.com/kartikey-09/playslot and sign in with GitHub.
2. Choose **Apply** (or **Deploy Blueprint**). The first build takes several minutes.
3. The address is shown on the `playslot` service page. The admin password is under **Environment**, `ADMIN_PASSWORD`.

On the free plan the app sleeps after 15 minutes without visitors, and the next visit takes about a minute. The free
database ends after 30 days.

### Any other host

Any host that runs a container works. Give it an empty PostgreSQL database and these settings. Do not reuse a database
that had demo data: its demo player and demo admin would stay active.

| Setting | Value |
|---|---|
| `DATABASE_URL` | Connection string. The database user must be allowed to create the `btree_gist` extension |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin account. At least 12 characters. To change the password, change the setting and start the app again with it |
| `SEED_DEMO` | `false`. The demo player's password is public |
| `COOKIE_SECURE` | `true` (the default), and serve the app over https |
| `TRUST_PROXY` | Number of proxies in front of the app, usually `1` |

The health check is `GET /api/health`. Migrations run at start and are safe when several copies start together.

## Known limits

- Payment happens at the venue. There is no online payment, email or SMS.
- If two admins edit the same venue at the same time, the last save wins.
- A guest sees their bookings only in the browser they used. If its cookies are cleared, only an admin can cancel them.
- The limit of 10 upcoming bookings counts per guest or account. Phone numbers and emails are not verified, so someone
  determined can start again as a new guest. An SMS code would close this.
- There is no password reset, because it needs an email service.
- Rate limits are counted in each running copy. With several copies, move the counters to a shared store such as Redis.
