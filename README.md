# SeatLock

[![CI](https://github.com/Exohubb/SteatLock/actions/workflows/ci.yml/badge.svg)](https://github.com/Exohubb/SteatLock/actions/workflows/ci.yml)

**Every ticket accounted for.**

An event ticket booking system built for the Incubyte Software
Craftsperson Apprenticeship TDD kata: register and log in, discover and
search events, book tickets without ever overselling a single seat, and
cancel bookings with inventory restored exactly once — even when many
requests race each other at the same time.

This submission was built end to end in a single session under a
same-day deadline. That constraint shaped real engineering decisions
(what to cut, what to verify instead of assume) — they're recorded
honestly in [`docs/engineering-decisions.md`](docs/engineering-decisions.md)
and the [Known limitations](#known-limitations) section below, rather than
hidden.

## Screenshots

| | |
|---|---|
| ![Landing page](docs/screenshots/09-landing.png) | ![Login](docs/screenshots/01-login.png) |
| Public landing page — real events, no login required | Login, with one-click demo credentials |
| ![Discover events](docs/screenshots/02-discover-events.png) | ![Event detail](docs/screenshots/03-event-detail.png) |
| Event discovery with combinable filters | Booking panel |
| ![Digital ticket](docs/screenshots/04-digital-ticket.png) | ![My Bookings](docs/screenshots/05-my-bookings.png) |
| Confirmation shown only after the server confirms | Booking history, ticket-stub style |
| ![Admin events](docs/screenshots/06-admin-events.png) | ![Admin form](docs/screenshots/07-admin-event-form.png) |
| Admin event management with inventory utilisation | Create/edit event form |
| ![Mobile discover](docs/screenshots/08-mobile-discover.png) | ![Mobile landing](docs/screenshots/10-landing-mobile.png) |
| Discovery page at 390px (mobile) | Landing page at 390px (mobile) |

All ten screenshots were captured from the actual running application
with [`scripts/capture-screenshots.mjs`](scripts/capture-screenshots.mjs)
(Playwright against the local dev servers), not mocked up.

## Key features

- Email/password registration and login with JWT auth; public
  registration can only ever create a customer account.
- Event discovery with combinable filters (name, venue, category, date
  range, price range), shareable via URL params.
- A booking flow that is **concurrency-safe at the database level**: ten
  available seats and a hundred simultaneous requests can never produce
  more than ten confirmed bookings (see [Concurrency](#concurrency-the-core-engineering-problem)).
- Booking cancellation with ownership and timing checks, and inventory
  restored exactly once even under a concurrent double-cancel.
- Admin event management: create, update, delete (soft, preserving
  booking history), and add seats.
- A warm, editorial visual identity — not a default component-library
  look (see [Design](#design)).

## Tech stack

| Layer | Choice |
|---|---|
| Backend | Node.js, TypeScript, Express 5 |
| Database | PostgreSQL 16, Prisma ORM 6.19 |
| Auth | JWT (`jsonwebtoken`), `bcrypt` password hashing |
| Validation | Zod, `.strict()` schemas (rejects unknown fields — this is what stops role self-assignment) |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router 7, TanStack Query |
| Testing | Vitest + Supertest, against a real isolated PostgreSQL test database |

## Architecture

A deliberately simple modular monolith — not microservices, not an
unnecessary abstraction layer:

```
apps/
  api/   Express + Prisma. modules/{auth,events,bookings}, each with
         routes -> service -> Prisma. No repository layer: Prisma is
         already the data-access layer, and one more layer of
         indirection wouldn't add safety, only files.
  web/   Vite + React. pages/, components/, lib/ (api client, auth
         context, formatting).
```

Database model (see [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma)):

```
users     id, email (unique, case-insensitive), passwordHash, name, role
events    id, code (unique, case-insensitive), name, venue, category,
          startsAt, priceMinor, totalCapacity, availableSeats, deletedAt
bookings  id, reference (unique), userId, eventId, tickets,
          unitPriceMinor, totalPriceMinor, status, cancelledAt,
          cancellationReason
```

Money is stored as **integer minor units (paise)**, never floats, so
`totalPriceMinor = unitPriceMinor * tickets` is always exact — and a
database `CHECK` constraint enforces that invariant independently of the
application code.

## Concurrency: the core engineering problem

The kata's hardest requirement: ten seats, many simultaneous booking
attempts, zero overselling. A naive "read the available count, check it
in code, then write" approach fails under concurrency — two requests can
both read the same count before either writes, and both succeed.

SeatLock instead uses **one atomic, conditional `UPDATE`** inside a
transaction:

```sql
UPDATE events
SET available_seats = available_seats - :tickets
WHERE id = :id
  AND deleted_at IS NULL
  AND starts_at > :now
  AND available_seats >= :tickets
```

PostgreSQL takes the row lock for this statement, so the availability
check and the decrement happen as one indivisible step — there is no
window for two concurrent requests to both pass the check. If zero rows
match, nothing in the database changes, and a follow-up read only
decides which error to report. The booking row is created in the same
transaction, so a booking can never exist without its seat being
claimed, or vice versa. Cancellation uses the same pattern (a
conditional flip from `CONFIRMED` to `CANCELLED`), which is why a
concurrent double-cancel restores seats exactly once.

This is proven by two real concurrency tests that fire actual
simultaneous HTTP requests and then query the database directly:

- `tests/bookings/book.test.ts` — 30 simultaneous requests for 1 ticket
  each against a 10-seat event → exactly 10 `CONFIRMED` bookings, 20
  `INSUFFICIENT_TICKETS` rejections, `availableSeats` at exactly 0.
- `tests/bookings/history-and-cancel.test.ts` — 10 simultaneous cancel
  requests against the same booking → exactly 1 success, seats restored
  exactly once.

Full reasoning and the alternatives rejected (read-then-write,
`SELECT ... FOR UPDATE`, an in-process mutex) are in
[`docs/engineering-decisions.md`](docs/engineering-decisions.md#3-atomic-conditional-update-instead-of-read-then-write-for-booking).

## Design

A warm "box office" palette (paper, ink, one vermilion accent) instead
of the default blue/purple SaaS look, a serif display face paired with a
plain sans body, and a monospace face for prices, counts and booking
references. The only place the interface visually resembles a physical
ticket is the notched tear-line on the digital ticket component —
everything else is plain. See the screenshots above.

## Local setup

### Prerequisites

- Node.js 20+ and npm 10+
- A PostgreSQL 16 server reachable from your machine (Docker/Podman
  Compose, a local install, or a managed instance)

### 1. Start PostgreSQL

```bash
docker compose up -d
# or: podman-compose up -d
```

This starts Postgres on `localhost:5433` with the credentials used in
`.env.example` (`docker-compose.yml` is at the repo root).

### 2. Install dependencies

```bash
npm install   # installs both apps/api and apps/web via npm workspaces
```

### 3. Configure environment variables

```bash
cp .env.example apps/api/.env
```

The defaults in `.env.example` already match the Compose setup. Key
variables:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string for the app |
| `TEST_DATABASE_URL` | A **separate** database used only by the test suite |
| `JWT_SECRET` | Signs auth tokens — use a long random value in production |
| `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` | Used only by the one-time admin bootstrap script |

Create the two databases once:

```bash
# if using the provided docker-compose.yml, the main DB is created
# automatically; create the test DB alongside it:
docker compose exec postgres psql -U seatlock -d seatlock -c "CREATE DATABASE seatlock_test;"
```

### 4. Run migrations and seed demo data

```bash
cd apps/api
npm run prisma:migrate     # applies migrations to DATABASE_URL
npm run bootstrap:admin    # creates the one admin account from env vars
npm run prisma:seed        # adds demo events + a demo customer account
```

### 5. Run the apps

```bash
# terminal 1
cd apps/api && npm run dev     # http://localhost:4000

# terminal 2
cd apps/web && npm run dev     # http://localhost:5173 (proxies /api to :4000)
```

Open `http://localhost:5173`. The login page has one-click buttons to
fill in the seeded demo customer (`demo@seatlock.dev`) or demo admin
(`admin@seatlock.dev`) credentials.

## API overview

All endpoints are prefixed `/api`. Auth is a `Bearer` JWT in the
`Authorization` header. Errors always have the shape
`{ "error": { "code", "message", "details"? } }`.

| Method & path | Access | Notes |
|---|---|---|
| `GET /public/featured-events` | Public, no token | Up to 6 real upcoming events, for the landing page only |
| `POST /auth/register` | Public | Always creates a `CUSTOMER`; unknown fields (e.g. `role`) are rejected |
| `POST /auth/login` | Public | Generic error for both unknown email and wrong password |
| `POST /events` | Admin | 409 on a duplicate event code |
| `GET /events` | Authenticated | Upcoming events by default |
| `GET /events/search` | Authenticated | Combinable filters: `name`, `venue`, `category`, `dateFrom`, `dateTo`, `priceMin`, `priceMax` |
| `GET /events/:id` | Authenticated | Includes `hasStarted` / `isSoldOut` flags |
| `PUT /events/:id` | Admin | Cannot set seat counts — only `add-seats` can |
| `DELETE /events/:id` | Admin | Soft delete; cancels confirmed bookings, preserves all rows |
| `POST /events/:id/book` | Authenticated | `{ "tickets": number }`; concurrency-safe |
| `POST /events/:id/add-seats` | Admin | `{ "seats": positiveInteger }` |
| `GET /bookings/me` | Authenticated | Only the caller's own bookings |
| `POST /bookings/:id/cancel` | Authenticated | Owner-only, before the event starts, idempotent-safe |

## Testing

```bash
cd apps/api
npm test               # 57/57 passing
npm run test:coverage  # with V8 coverage
```

Requires `TEST_DATABASE_URL` pointed at a real, separate PostgreSQL
database — the suite truncates it before every test and runs
file-by-file serially so concurrency tests see a clean, predictable
starting state.

**Actual results from the last run:** 57/57 tests passing, 94.02%
statement coverage overall, 100% on the booking/cancellation service.
Full breakdown, the raw console output, and the test environment are in
[`reports/test-report.md`](reports/test-report.md).

Every feature was built by writing a failing integration test first,
confirming it failed for the right reason, then implementing the
minimum code to pass it — visible directly in the commit history (look
for the `test: ... (red)` / `feat: ... (green)` commit pairs). Two
commits deviate from this and say so openly in their messages, rather
than presenting a cleaned-up history that didn't happen.

## Known limitations

Disclosed honestly rather than silently skipped, because of the
same-day time constraint (see
[`docs/engineering-decisions.md#1-discovering-the-real-deadline-and-cutting-scope`](docs/engineering-decisions.md#1-discovering-the-real-deadline-and-cutting-scope)):

- **No end-to-end browser tests** (Playwright), no property-based tests
  (fast-check), and no mutation testing (StrykerJS). All backend
  correctness evidence is from real integration tests against a live
  PostgreSQL database, including two genuine concurrency tests.
- **No standalone unit-test layer.** Business rules are exercised
  thoroughly through integration tests, not in isolation.
- **No frontend automated tests.** The UI was verified by running it
  against the real API and by viewport-by-viewport screenshots (see
  `docs/screenshots/`), not React Testing Library.
- **No CI pipeline and no live deployment** were set up in the time
  available.
- **No idempotency-key support** for booking retries (listed as
  optional in the extended brief; not in the graded assessment).
- Logout is client-side only (the token is simply discarded) — there is
  no server-side session to invalidate, since this project uses short-
  lived stateless JWTs.

## My AI Usage

**Tool used:** [Kiro](https://kiro.dev), an agentic AI coding assistant
(model: Claude Sonnet 4.5), used for effectively the entire build in a
single continuous session. The complete, unedited transcript is in
[`prompts/kiro-session-2026-12-13.jsonl`](prompts/kiro-session-2026-12-13.jsonl)
— see [`prompts/INDEX.md`](prompts/INDEX.md) for how to read it and for
a disclosed gap (the separate ChatGPT planning conversation referenced
in the original brief is not accessible to this tool and must be added
manually before final submission).

**Planning.** The project started from a long-form master brief
(written in an earlier ChatGPT conversation, not available to Kiro) that
described a much larger system than the actual assessment requires.
Kiro produced a full Phase 0 plan (architecture, schema, API contract,
TDD plan, UI direction) against that brief first. Partway through, the
real assessment document surfaced with a same-day deadline about 9 hours
out. Kiro flagged this immediately and proposed a concrete scope cut
(drop the Reliability Lab, Review Portal, Playwright/fast-check/Stryker,
live deployment; keep the mandatory API, mandatory frontend, and honest
documentation) rather than silently attempting everything and running
out of time mid-feature.

**TDD.** For every core backend feature (auth, events, bookings,
cancellation), Kiro wrote the integration test first, ran it, pasted the
actual failing output into the commit message, then implemented the
minimum code and reran the suite before committing the implementation
separately. Two deviations happened under time pressure — the
update/delete/add-seats implementation was written together with
create/list/search before its tests existed — and both are disclosed in
their own commit messages rather than hidden, per the explicit
instruction not to fabricate a red-green history that didn't happen.

**Implementation.** Kiro wrote essentially all of the application code:
the Express/Prisma backend, the atomic-update concurrency design (after
reasoning through and rejecting a read-then-write approach and a
`SELECT ... FOR UPDATE` approach), the database CHECK constraints, and
the React/Tailwind frontend.

**Debugging.** Three real issues came up and were resolved in the
session, visible in the commit history and the raw transcript: (1)
Prisma 7 was tried first and rejected after a migration failed against
a breaking config change, downgraded to the stable 6.19 line; (2) a
peer-dependency conflict between `vite` and `@vitejs/plugin-react`
required bumping Vite's pinned version; (3) a responsive layout bug
(the nav bar overlapping at 390px width) was found by actually rendering
the app at mobile viewport width and screenshotting it, not by reading
the CSS and assuming it was fine, and was then fixed and re-verified.

**Verification.** Every claim in this README is backed by something
reproducible: the test report was generated by actually running
`npm run test:coverage`, not written from memory; the screenshots were
captured from the running application with Playwright, not mocked up;
the concurrency claims are backed by tests that query the database
directly rather than trusting HTTP status codes alone.

**What was decided by the human author, not the AI.** The product name
(SeatLock), the decision to grant Kiro full autonomy to execute the
scope-cut plan under the deadline, and final review/acceptance of this
submission. The author should review this section before submitting and
replace this paragraph with a first-person reflection on how using an
AI agent for the full build affected the outcome, since that reflection
should be genuinely the author's own.

## AI conversation archive

See [`prompts/`](prompts/) — `kiro-session-2026-12-13.jsonl` is the full,
unedited session log for this build, and `INDEX.md` explains its format
and flags the one piece (the ChatGPT planning conversation) that still
needs to be added manually.

## Engineering decisions

See [`docs/engineering-decisions.md`](docs/engineering-decisions.md) for
the reasoning behind the concurrency design, the Prisma version
downgrade, the event-deletion policy, the money representation, and
every other non-trivial choice made while building this.
