# PRD: PlaySlot, a sports venue booking app

| Field | Value |
|---|---|
| Source | Hudle Full-Stack Engineer two-day assignment |
| Status | v1.2, 2026-12-25. This is the build scope. |
| Related | [Architecture](ARCHITECTURE.md), [API contract](API.md), [database schema](../api/migrations/001_init.sql) |

## 1. Goal

A player finds a venue, sees which slots are free on a date, books one, and can cancel it later. An admin
runs the venues, their courts, opening hours and prices, and sees every booking.

**The one rule that must never break: a court is never booked twice for the same time.**

## 2. Requirements

Each assignment line, what it means here, and how it is proven.

| ID | Assignment asks for | What we build | Proof |
|---|---|---|---|
| R1 | Venue discovery: name, sport, location, price | Venue list with search, sport filter and city filter. Each card shows name, sports, area and city, and "from" price | API test, browser test |
| R2 | Venue details: slots for a selected date | Venue page with a date picker (30 days at a glance, a calendar up to 90 days) and a slot grid per court, grouped into morning, afternoon and evening. Every slot shows time, price and state | API test, browser test |
| R3 | Booking with basic details | Pick a slot, give name, phone and email, get a booking code. No account needed | API test, browser test |
| R4 | A booked slot is no longer available | Database constraint rejects any overlap. The loser of a race gets "slot just taken" and a fresh grid | Race test with 25 parallel requests |
| R5 | My bookings, cancel an upcoming one | Upcoming, past and cancelled tabs. Cancel is allowed until the start time and frees the slot | API test, browser test |
| R6 | Admin: add or edit venues, manage slots, view bookings | Venue and court forms, weekly hours with prices, special hours for chosen dates, block and unblock slots, filterable bookings list | API test, browser test |
| R7 | Responsive on desktop and mobile | Every screen works from 360 px up | Browser test at phone and desktop size |

Bonus items:

| Bonus | Where |
|---|---|
| Automated tests | `api/test`, `web/src`, `e2e/` |
| Docker Compose | `docker-compose.yml`, one app image plus PostgreSQL |
| Deployed version | One image, one port, a health check. Needs a hosting account, see README |
| UI/UX and responsive polish | Section 6 |
| Clear structure | `api/`, `web/`, `e2e/`, `docs/` |
| Concise README | `README.md` |

## 3. Rules

| ID | Rule |
|---|---|
| BR-1 | **One guard for occupancy.** Bookings and admin blocks are rows in one table, `reservations`. An exclusion constraint forbids two `CONFIRMED` rows that overlap on one court. No code path can bypass it. |
| BR-2 | **Slots are calculated, not stored.** Slots of a date = the hours in force that day, cut into `slot_minutes` pieces. A leftover shorter than one slot is not offered. |
| BR-3 | **Price belongs to the hours.** Each weekly window has its own price per slot, so peak pricing is a second window, not a separate feature. |
| BR-4 | **The server decides.** The client sends the court, the start time and the price it showed. The server works out the end time and price, and rejects a start time that is not a real slot. If the price changed, the answer is `PRICE_CHANGED`, so nobody is charged a price they did not see. |
| BR-5 | **Price is copied to the booking.** Later price changes never alter an existing booking. |
| BR-6 | **Editing hours never touches existing bookings.** A new slot that overlaps an old booking shows as booked. |
| BR-7 | **Booking window:** today and the next 89 days, for slots that have not started. |
| BR-8 | **Cancel** is allowed for a confirmed booking that has not started. An admin can cancel for a player under the same rule. |
| BR-9 | **Limit:** 10 upcoming bookings per player. Booking is free up front, so without a limit one account could take a whole venue. |
| BR-10 | **Blocks** cannot cover a confirmed booking. The admin cancels the booking first. |
| BR-11 | **Nothing is deleted.** Venues and courts are switched to inactive. That hides them and stops new bookings; existing bookings stay valid. |
| BR-12 | **Safe retry.** The client sends an `Idempotency-Key`. Repeating a request returns the first booking instead of an error. |
| BR-13 | **Money** is whole paise. **Instants** are stored in UTC. **Dates and opening hours** mean India time (`Asia/Kolkata`). |
| BR-14 | **Special hours.** A court can have its own hours and prices for a date. They replace the weekly hours on that date only. |
| BR-15 | **Guests.** A guest is a user without a password, known by a cookie in one browser. All booking rules, including the limit, apply the same way. Registering or signing in keeps the guest's bookings. |

## 4. Accounts and access

| Topic | Decision |
|---|---|
| Browsing | Public, no login |
| Booking | As a guest with name, phone and email, or with an account |
| Why have accounts too | A guest sees their bookings only in the browser they used. An account shows them everywhere |
| Why not look up bookings by phone number | Anyone who knows a number could read and cancel that person's bookings |
| Session | Random token in an `HttpOnly`, `SameSite=Lax` cookie. Only its hash is stored. Logout removes it from the database |
| Roles | `GUEST`, `USER` and `ADMIN`, checked on the server for every admin route |
| Someone else's booking | `404`, so ids cannot be probed |
| Abuse | Rate limits on all routes, stricter on login, register and starting as a guest |

## 5. What changed from the earlier product PRD

An earlier PRD describes a full marketplace. This table records what the assignment changes.

| Topic | Earlier PRD | This build | Why |
|---|---|---|---|
| Backend | Java, Spring Boot | Node.js, Express | Assignment allows only Node or Laravel |
| Frontend | Chosen later | Next.js with React | Assignment allows React or Next.js. Home and venue pages arrive ready from the server, which helps slow phones and search engines |
| Language | Java | JavaScript | One language in the browser and on the server |
| Database | MySQL, one row per 30-minute unit | PostgreSQL, one row per booking | PostgreSQL can forbid overlapping time ranges directly, which removes the unit rows |
| User interface | Later phase | Built, responsive | Required |
| Admin | No UI | Built | Required |
| Login | Phone OTP | Guest booking, or email and password | OTP needs a paid SMS provider |
| Payment | Razorpay, holds, refunds | Pay at the venue, confirmed at once | Not in the assignment |
| Split payment, coupons, reschedule, notifications | In scope | Out | Not in the assignment |
| Booking window | 30 days | 90 days | Regular groups plan further ahead |
| Lead time | Online booking closes 30 minutes before the start | Booking is open until the start | Not in the assignment, and one rule less to explain |
| Partner roles, walk-ins | Owner, manager, staff | One admin role. A walk-in is recorded as a block with a reason | "Simple admin interface" |
| Queues, cache, search engine | SQS, Valkey, OpenSearch | None | PostgreSQL is enough at this size |
| Kept as is | Slots from rules, price copied to booking, one occupancy guard, IST/UTC rules, `404` for foreign bookings | Same | Still correct |

## 6. Screens

| Screen | Path | Must have |
|---|---|---|
| Discover | `/` | Search, sport and city filters kept in the URL, venue cards |
| Venue | `/venues/:id` | Date strip, slot grid per court, slot states that do not depend on colour alone |
| Confirm booking | dialog or panel on the venue page | Summary, name and phone prefilled, "Pay at venue" |
| Sign in / register | `/login`, `/register` | Returns to where the player was |
| My bookings | `/bookings` | Upcoming, past, cancelled. Cancel asks for confirmation |
| Admin venues | `/admin/venues`, `/admin/venues/new`, `/admin/venues/:id` | Venue form, courts, weekly hours and prices |
| Admin slots | `/admin/venues/:id/slots` | Date picker, block and unblock |
| Admin bookings | `/admin/bookings` | Filter by venue, date, status and text. Pages |

Every screen has a loading, an empty and an error state. Keyboard use, visible focus and labels are required.

## 7. Quality targets

| Area | Target |
|---|---|
| Correctness | 25 parallel requests for one slot give exactly 1 booking and 24 `SLOT_TAKEN` |
| Security | Parameterised SQL only, input validated at the API, security headers, no secret in the repository, app does not start in production with a missing or weak admin password |
| Operations | Health endpoint checks the database, JSON logs with a request id, graceful shutdown, migrations run at start and are safe with several instances |
| Setup | From a clean copy to a running app with one command, and one command for all tests. Only Docker is needed |

## 8. Out of scope

Online payment, refunds, notifications, coupons, split payment, reschedule, reviews, maps, image upload, password
reset (needs email), many slots in one booking, windows that cross midnight.
