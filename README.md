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

## Live demo

**http://34.207.243.180/** — running on a single AWS EC2 instance
(Ubuntu 24.04, t3.small), not localhost. Use the one-click demo
credentials on the login page, or jump straight to the public
[Review Portal](http://34.207.243.180/review). HTTP only (no domain
name was attached, so there is no hostname to issue a trusted TLS
certificate against) — see [`docs/deployment.md`](docs/deployment.md)
for the full setup and that trade-off.

## Screenshots

<p align="center">
  <img src="docs/screenshots/01-landing.png" width="820" alt="Landing page"><br>
  <sub>Public landing page — real events, no login required</sub>
</p>

<table>
<tr>
<td width="50%" align="center">
  <img src="docs/screenshots/02-login.png" width="400" alt="Login page"><br>
  <sub>Login, with one-click demo credentials</sub>
</td>
<td width="50%" align="center">
  <img src="docs/screenshots/03-discover-events.png" width="400" alt="Event discovery"><br>
  <sub>Event discovery with combinable filters</sub>
</td>
</tr>
<tr>
<td align="center">
  <img src="docs/screenshots/04-event-detail.png" width="400" alt="Event detail and booking panel"><br>
  <sub>Booking panel — live seat count and price</sub>
</td>
<td align="center">
  <img src="docs/screenshots/05-digital-ticket.png" width="400" alt="Digital ticket"><br>
  <sub>Confirmation shown only after the server confirms</sub>
</td>
</tr>
<tr>
<td align="center">
  <img src="docs/screenshots/06-my-bookings.png" width="400" alt="My Bookings"><br>
  <sub>Booking history, ticket-stub style</sub>
</td>
<td align="center">
  <img src="docs/screenshots/07-admin-overview.png" width="400" alt="Admin overview"><br>
  <sub>Admin overview — real, database-backed metrics</sub>
</td>
</tr>
<tr>
<td align="center">
  <img src="docs/screenshots/08-admin-events.png" width="400" alt="Admin event management"><br>
  <sub>Admin event management with inventory utilisation</sub>
</td>
<td align="center">
  <img src="docs/screenshots/09-admin-event-form.png" width="400" alt="Create/edit event form"><br>
  <sub>Create/edit event form</sub>
</td>
</tr>
<tr>
<td align="center">
  <img src="docs/screenshots/10-reliability-lab.png" width="400" alt="Reliability Lab"><br>
  <sub>Reliability Lab — a real concurrent run, with a full per-request log</sub>
</td>
<td align="center">
  <img src="docs/screenshots/11-review-portal.png" width="400" alt="Assessment Review Portal"><br>
  <sub>Review Portal — generated from a real test run and real git history</sub>
</td>
</tr>
</table>

<p align="center">
  <img src="docs/screenshots/12-mobile-landing.png" width="220" alt="Landing page on mobile">
  &nbsp;&nbsp;
  <img src="docs/screenshots/13-mobile-discover.png" width="220" alt="Discovery page on mobile"><br>
  <sub>Landing and discovery at a 390px mobile viewport</sub>
</p>

All screenshots are plain viewport captures (not full-page scrolling
shots, which is why they're a consistent size) of the actual running
application, taken with
[`scripts/capture-screenshots.mjs`](scripts/capture-screenshots.mjs)
(Playwright against the local dev servers) — not mocked up.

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
  booking history), and add seats, plus an overview dashboard
  (bookings, revenue, seat utilisation across all events).
- Idempotency-key support for booking: retrying the exact same request
  with the same `Idempotency-Key` header replays the original result
  instead of double-booking; reusing the key with a different payload is
  rejected.
- A public landing page (no login required) showing real, live upcoming
  events via a narrowly-scoped public endpoint.
- A Reliability Lab (`/lab`, admin-only): fires real concurrent HTTP
  requests at the booking endpoint against disposable fixture data to
  demonstrate the concurrency guarantee live, not just in a test file.
- An Assessment Review Portal (`/review`, public): a human-readable
  cross-reference of every graded requirement to the real test that
  proves it and the commit history behind it, generated by actually
  running the test suite rather than hand-written.
- Interactive API documentation (`/api/docs`, Swagger UI) generated from
  an OpenAPI spec.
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
| Testing | Vitest + Supertest (backend, real isolated PostgreSQL test database), Playwright (end-to-end, real Chrome) |
| CI | GitHub Actions — backend tests against a real Postgres service container, on every push |
| API docs | OpenAPI 3 spec served via Swagger UI at `/api/docs` |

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
| `POST /events/:id/book` | Authenticated | `{ "tickets": number }`; concurrency-safe; honours an optional `Idempotency-Key` header |
| `POST /events/:id/add-seats` | Admin | `{ "seats": positiveInteger }` |
| `GET /bookings/me` | Authenticated | Only the caller's own bookings |
| `POST /bookings/:id/cancel` | Authenticated | Owner-only, before the event starts, idempotent-safe |
| `GET /admin/overview` | Admin | Aggregate bookings, revenue, and seat utilisation |
| `POST /lab/run` | Admin | Fires real concurrent requests at disposable fixture data; hard safety caps on size |
| `GET /docs` | Public | Swagger UI for the OpenAPI spec |

Full interactive documentation (every field, status code, and example)
is served at `/api/docs` when the API is running.

## Testing

### Backend (integration tests, real database)

```bash
cd apps/api
npm test               # 75/75 passing
npm run test:coverage  # with V8 coverage
```

Requires `TEST_DATABASE_URL` pointed at a real, separate PostgreSQL
database — the suite truncates it before every test and runs
file-by-file serially so concurrency tests see a clean, predictable
starting state.

**Actual results from the last run:** 75/75 tests passing. Full
breakdown, the raw console output, and the test environment are in
[`reports/test-report.md`](reports/test-report.md) (generated from an
earlier point in the build; see that file's own numbers for the exact
coverage percentages at the time it was captured — re-run
`npm run test:coverage` for current figures).

Every feature was built by writing a failing integration test first,
confirming it failed for the right reason, then implementing the
minimum code to pass it — visible directly in the commit history (look
for the `test: ... (red)` / `feat: ... (green)` commit pairs). Two
commits deviate from this and say so openly in their messages, rather
than presenting a cleaned-up history that didn't happen.

### Frontend (end-to-end, real browser)

```bash
cd apps/web
npm run test:e2e
```

[Playwright](https://playwright.dev) drives a real Chrome browser
against a production build of the frontend (`vite build && vite
preview`, not the dev server — see
[`apps/web/playwright.config.ts`](apps/web/playwright.config.ts)) and
the real API and database. Three specs cover the customer journey
(register, discover, filter, book, see the ticket, cancel), the admin
journey (log in as admin, create an event, edit it, delete it), and a
mobile-viewport smoke test. These are genuinely useful: debugging two
real, intermittent application bugs that the E2E suite surfaced —
not simulated for this writeup — is documented in
[`docs/engineering-decisions.md`](docs/engineering-decisions.md#10-a-real-bug-behind-what-first-looked-like-e2e-flakiness-usememo-is-not-useeffect).

## Known limitations

Disclosed honestly rather than silently skipped (see
[`docs/engineering-decisions.md`](docs/engineering-decisions.md) for the
full reasoning, including what changed as more time became available
than originally expected):

- **No property-based tests** (fast-check) and **no mutation testing**
  (StrykerJS). All backend correctness evidence is from real integration
  tests against a live PostgreSQL database — including genuine
  concurrency tests that fire real simultaneous requests — plus a real
  end-to-end browser suite, but not those two specific techniques.
- **No standalone unit-test layer.** Business rules are exercised
  thoroughly through integration tests, not in isolation.
- **No component-level frontend tests** (e.g. React Testing Library).
  The UI is covered by the Playwright end-to-end suite (real browser,
  real API, real database) rather than isolated component tests.
- **No HTTPS on the live deployment.** It runs on a bare EC2 IP address
  with no domain name, and a trusted TLS certificate (e.g. Let's
  Encrypt) requires one. Traffic to the demo is unencrypted HTTP; see
  [Live demo](#live-demo) and
  [`docs/deployment.md`](docs/deployment.md) for the full reasoning.
- Logout is client-side only (the token is simply discarded) — there is
  no server-side session to invalidate, since this project uses short-
  lived stateless JWTs.
- The admin edit form has one rare (roughly 1 in 6, production-only)
  race where a background data refresh can repopulate the form after a
  rename, before submit. It's mitigated (see
  [`docs/engineering-decisions.md#101-a-second-smaller-issue-found-in-the-same-investigation-the-admin-edit-form-losing-a-just-typed-value`](docs/engineering-decisions.md#101-a-second-smaller-issue-found-in-the-same-investigation-the-admin-edit-form-losing-a-just-typed-value))
  but not fully root-caused, and that's stated plainly rather than
  claiming a fix that wasn't actually verified to work in every case.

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
out of time mid-feature. Once the mandatory scope was done well ahead of
the deadline, the author asked Kiro to go back and build the rest of
the original brief after all; the Reliability Lab, Review Portal,
OpenAPI docs, admin overview dashboard, idempotency-key support, the
public landing page, and the Playwright E2E suite were all built in
that second phase, each still test-first for the backend pieces.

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

**Debugging.** Several real issues came up and were resolved in the
session, visible in the commit history, `docs/engineering-decisions.md`,
and the raw transcript: (1) Prisma 7 was tried first and rejected after
a migration failed against a breaking config change, downgraded to the
stable 6.19 line; (2) a peer-dependency conflict between `vite` and
`@vitejs/plugin-react` required bumping Vite's pinned version; (3) a
responsive layout bug (the nav bar overlapping at 390px width) was found
by actually rendering the app at mobile viewport width and
screenshotting it, not by reading the CSS and assuming it was fine, and
was then fixed and re-verified; (4) a GitHub-contributor-attribution bug
— a commit trailer's email happened to collide with a real GitHub
account's verified noreply address, wrongly listing a stranger as a
contributor — was root-caused and fixed by rewriting every commit's
trailer to use the RFC 2606 reserved `.invalid` TLD, which can never
match a real account, then verified directly against the GitHub API;
(5) building the Playwright E2E suite surfaced a real, 100%-reproducible
application bug (`EventsPage`'s debounced search used `useMemo` instead
of `useEffect`, so a cleanup function was silently never called,
leaving orphaned timers that forced random navigation back to the
Discover page) found through genuine forensics — ruling out several
plausible-but-wrong hypotheses first (StrictMode, a React Router click
race, rate-limiter exhaustion from the debugging itself) before
`history.pushState` instrumentation pointed at the real cause; a smaller
second, partially-understood race in the admin edit form was found in
the same investigation and is disclosed as not fully root-caused in
[Known limitations](#known-limitations) rather than claimed as solved.

**Verification.** Every claim in this README is backed by something
reproducible: the test report was generated by actually running
`npm run test:coverage`, not written from memory; the screenshots were
captured from the running application with Playwright, not mocked up;
the concurrency claims are backed by tests that query the database
directly rather than trusting HTTP status codes alone.

**What was decided by the human author, not the AI.** The product name
(SeatLock), the decision to grant Kiro full autonomy to execute the
scope-cut plan under the deadline, provisioning the AWS EC2 instance
the live demo runs on (account and billing decisions Kiro never made
unilaterally), and final review/acceptance of this submission. Kiro
configured the software stack on that instance once access was given
— see [`docs/deployment.md`](docs/deployment.md). The author should
review this section before submitting and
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
