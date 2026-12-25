# Checklist

Every point of the assignment: what was done, where it is, and how to check it yourself.
Start the app with `docker compose up --build --wait` and open http://localhost:3000. The accounts are in the
[README](../README.md).

## Required features

| Point | What was done | Check it yourself |
|---|---|---|
| **Venue discovery** | The home page lists venues with name, sport, location and lowest price. Search, sport and city filters | Search for "table tennis bengaluru" |
| **Venue details** | A venue page with 30 days to choose from, a calendar up to 90 days, and slots with time, price and state | Open a venue and choose another date |
| **Booking** | Choose a free slot and give name, phone and email. No account needed. You get a booking code | Book a slot without signing in |
| **Booking availability** | PostgreSQL refuses two overlapping bookings on one court, also when requests arrive together | Open the same slot in two browsers and book it in both. The second one is told that it is gone |
| **My bookings** | Upcoming, past and cancelled bookings. Cancel until the start time, which frees the slot | Cancel your booking and look at the slot again |
| **Admin** | Add and edit venues, courts, hours and prices. Block and unblock slots, set special hours for a date. See all bookings | Sign in as the admin and open **Admin** |
| **Usability** | Every screen works from 360 px wide up to desktop | Make the browser narrow, or open it on a phone |

The rules behind these features are in the [requirements](PRD.md).

## Tech stack

| Area | Allowed | Used |
|---|---|---|
| Frontend | React.js or Next.js | Next.js 16 with React 19 |
| Backend | Node.js (Express / NestJS) or Laravel | Node.js 24 with Express 5 |
| Database | MySQL or PostgreSQL | PostgreSQL 17 |
| Styling | Any | Custom CSS |

## Bonus points

### 1. Automated tests for important functionality

`./test.sh` runs everything in Docker with one command.

| Tests | Where | What they protect |
|---|---|---|
| 82 API tests on a real PostgreSQL | [`api/test`](../api/test) | 25 people booking one slot at once, booking against an admin block, limits, cancelling, access to other people's bookings, sign-in, India time, migrations |
| 71 web tests | `web/src`, files ending in `.test.js` | Dates, prices, page numbers, opening hours, safe return after sign-in |
| 10 browser tests | [`e2e`](../e2e) | Five complete journeys, each at desktop and phone size |

GitHub Actions runs them on every push: [`ci.yml`](../.github/workflows/ci.yml).

### 2. Docker and Docker Compose

`docker compose up --build --wait` starts the app and its database, creates the tables and adds demo data. Nothing else
has to be installed or configured.

| File | Purpose |
|---|---|
| [`Dockerfile`](../Dockerfile) | One image with the web app and the API. It runs without root rights and has a health check |
| [`docker-compose.yml`](../docker-compose.yml) | The app and PostgreSQL. Data survives a restart |
| [`docker-compose.test.yml`](../docker-compose.test.yml), [`test.sh`](../test.sh) | All tests, apart from the running app |

### 3. A deployed working version

[`render.yaml`](../render.yaml) sets up the app and database on Render. A push to `main` goes live only after all tests
pass. Steps: [deploy](DEPLOY.md).

Live address: **https://playslot-6xy7.onrender.com**. It runs on a free plan and sleeps when nobody uses it, so the first
visit can take a minute. The demo player account works there. The admin password is different and is given on request.

### 4. Thoughtful UI/UX and polished responsive behaviour

| | |
|---|---|
| ![Venue page on a desktop](images/venue-desktop.png) | ![Booking on a phone](images/booking-phone.png) |

- Each sport has its own court drawing and colour, so a venue is recognisable without a photo.
- A slot shows its state in words and style, not by colour alone.
- On a phone the booking panel comes up from the bottom, and dates swipe in one row.
- A slot that was just taken, a changed price or a lost connection gets a clear message, and nobody is booked twice.
- Works with the keyboard and has labels for screen readers. Every screen has a loading, an empty and an error state.

![Admin slots page](images/admin-slots.png)

### 5. Clear project structure and maintainable code

- One folder per feature in both `api/src` and `web/src`. The layout is in the [README](../README.md#project-layout).
- Each rule lives in one place. For example, [`slots.js`](../api/src/venues/slots.js) is the only definition of a slot, for
  players, admins and booking.
- ESLint checks both parts on every push.
- [Architecture](ARCHITECTURE.md) and [API contract](API.md) describe how the parts work together.

### 6. A concise README with straightforward setup

The [README](../README.md) starts the app with one command and tests it with another. Longer topics have their own
documents: [development](DEVELOP.md) and [deploy](DEPLOY.md).
