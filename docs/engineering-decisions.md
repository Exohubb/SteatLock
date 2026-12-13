# Engineering decision log

This log records the decisions actually made while building SeatLock,
in the order they came up. It exists so a reviewer (or a future me)
can see the reasoning without re-deriving it, and so I can discuss it
accurately in an interview.

---

## 1. Discovering the real deadline and cutting scope

**Context.** Planning began against a long-form master brief that
described a much larger system: a Reliability Lab, an Assessment
Review Portal, Playwright E2E, fast-check property tests, StrykerJS
mutation testing, a full design system, and live deployment. Partway
through planning, the actual Incubyte assessment document and its
deadline (10:00 PM IST the same day, roughly 9 hours away at that
point) came to light.

**Problem.** The original scope could not be built to a defensible
quality bar in the remaining time. Attempting all of it would have
produced a worse submission than doing the mandatory parts well.

**Decision.** Cut, in this order of priority: (1) the mandatory API
and business rules, with genuine TDD and real concurrency tests, (2)
the mandatory React frontend, (3) documentation and AI-usage
transparency, (4) anything else only if time remained. Dropped
entirely: the Reliability Lab, the Review Portal, Playwright E2E,
fast-check, StrykerJS, a bespoke design system, live deployment,
idempotency keys, and a public unauthenticated landing endpoint.

**Reasoning.** The assessment is graded on the items it explicitly
lists, on genuine TDD evidence, and on AI-usage transparency - not on
how many extra differentiators exist. A smaller, fully correct and
honestly documented submission is stronger evidence of engineering
judgment than a larger, half-finished one.

**Trade-offs.** No end-to-end browser tests, no mutation testing, no
property-based testing, no deployed instance. These are disclosed as
limitations rather than hidden.

**Evidence.** This conversation's early turns; the scope cut is
visible in what does and does not exist in this repository.

---

## 2. Prisma 7, then downgraded to Prisma 6.19.3

**Context.** `npm view prisma dist-tags.latest` resolved to
`8.0.0-rc.43` (a release candidate) and a separately pinned
`@prisma/client@7.10.1`. Prisma 7 turned out to require a new
`prisma.config.ts` + driver-adapter setup; `datasource { url =
env(...) }` in `schema.prisma`, the pattern this project (and nearly
all existing Prisma documentation and tooling familiarity) depends
on, is rejected outright with a migration error.

**Problem.** Learning and correctly wiring an unfamiliar
configuration pattern under a same-day deadline is a risk I don't
need to take; a one-line datasource is enough for this project.

**Alternatives.** (a) Learn the Prisma 7 adapter pattern. (b) Pin to
the stable Prisma 6 line, which still receives support and is what
the overwhelming majority of current tutorials, Stack Overflow
answers, and my own working knowledge assume.

**Decision.** Pinned `prisma` and `@prisma/client` to `6.19.3`.

**Trade-off.** Not on the newest major version. Acceptable: nothing
in this project needs a Prisma 7-only feature.

**Evidence.** `chore: initialize SeatLock workspace, Prisma schema
and migrations` commit message documents this explicitly.

---

## 3. Atomic conditional UPDATE instead of read-then-write for booking

**Context.** The assessment's central correctness requirement: ten
seats, many simultaneous booking attempts, zero overselling.

**Alternatives considered.**
- Read `availableSeats`, check in application code, then write.
  Rejected outright: two concurrent requests can both read the same
  count before either writes, and both succeed. This is the exact bug
  the assessment is testing for.
- `SELECT ... FOR UPDATE` then a separate `UPDATE`. Correct, but two
  round trips for no extra safety over the next option.
- Application-level mutex/lock (e.g., an in-memory semaphore keyed by
  event id). Rejected: does not hold under multiple backend
  instances, and the assessment explicitly warns against this.
- A single conditional `UPDATE events SET availableSeats =
  availableSeats - :n WHERE id = :id AND availableSeats >= :n AND
  startsAt > :now`, inside a transaction, with the booking row
  created in the same transaction.

**Decision.** The conditional `UPDATE`, chosen last above.

**Reasoning.** Postgres takes the row lock for the `UPDATE` statement
itself; the availability check and the decrement happen as one
indivisible step, so there is no window for two requests to both
pass the check. It also requires no extra round trip and no
additional locking primitive to reason about. The same pattern
(conditional `UPDATE` on `status = 'CONFIRMED'`) is reused for
cancellation, so a double-cancel race can restore seats at most once.

**Verification.** `tests/bookings/book.test.ts` fires 30 concurrent
HTTP requests at a 10-seat event and asserts exactly 10 confirmed
bookings and `availableSeats = 0` by querying the database directly,
not just checking HTTP status codes. `tests/bookings/history-and-cancel.test.ts`
does the equivalent for a 10-way concurrent double-cancel.

**Trade-offs.** The conditional `UPDATE` reports only "zero rows
matched" on failure; a follow-up read is needed to decide which error
message (not found / already started / insufficient tickets) to
return. That follow-up read is outside the write path and does not
reintroduce a race.

**Evidence.** `feat: implement concurrency-safe ticket booking
(green)` and `feat: implement booking history and cancellation
(green)` commits; `bookings.service.ts`.

---

## 4. Database-level CHECK constraints in addition to application checks

**Context.** The assessment and good practice both call for
enforcing invariants at more than one layer.

**Decision.** Added `CHECK` constraints directly in the migration SQL
(Prisma's schema DSL does not express `CHECK` in this version): seats
non-negative and capacity-bounded, non-negative price and capacity,
positive ticket counts, a booking's stored total must equal
`unitPrice * tickets`, and cancellation metadata must be present if
and only if the booking is cancelled. Also added case-insensitive
unique indexes on event code and user email.

**Reasoning.** If a future code change introduced a bug in the
application layer, the database itself would still refuse to store
an impossible row. This is cheap to add and directly addresses the
assessment's "enforce at the database level, not just application
level" requirement for the unique event code, and extends the same
principle to the other invariants.

**Evidence.** `apps/api/prisma/migrations/20261213073330_init/migration.sql`.

---

## 5. Soft-deleting events; cancelling their confirmed bookings, not deleting them

**Context.** The assessment requires `DELETE /api/events/:id` but
does not say what happens to existing bookings for that event, and
explicitly warns against silently destroying booking history.

**Alternatives.**
- Hard-delete the event row. Rejected: destroys history, and would
  orphan or cascade-delete bookings, which the project's foreign keys
  deliberately use `ON DELETE RESTRICT` to prevent.
- Soft-delete the event, leave its bookings untouched. Rejected:
  confusing for a customer who still sees a "confirmed" booking for
  an event that no longer exists anywhere they can find it.
- Soft-delete the event **and** cancel its confirmed bookings in the
  same transaction, recording why (`cancellationReason:
  EVENT_DELETED`), while keeping every row.

**Decision.** The third option.

**Reasoning.** The event disappears from discovery (every query
filters `deletedAt IS NULL`), the booking history stays complete and
truthful, and the customer sees an accurate cancelled status instead
of a booking for an event that silently vanished.

**Evidence.** `events.service.ts#deleteEvent`;
`tests/events/update-delete-seats.test.ts`.

---

## 6. Money as integer minor units (paise)

**Decision.** Every price and total is an integer number of paise
(`priceMinor`, `unitPriceMinor`, `totalPriceMinor`), formatted to
rupees only at the UI boundary.

**Reasoning.** Floating-point arithmetic on currency values can
produce rounding errors (`0.1 + 0.2 !== 0.3` in IEEE 754). An integer
minor-unit representation makes `totalPriceMinor = unitPriceMinor *
tickets` exact, and is simple enough not to need a decimal library.

**Evidence.** The `bookings_total_matches_unit_price` CHECK
constraint enforces this invariant at the database level too.

---

## 7. Token handling: Bearer JWT in `localStorage`, no refresh tokens

**Decision.** A single JWT with a 2-hour expiry, sent as
`Authorization: Bearer <token>`, stored in `localStorage` on the
client. No refresh token, no server-side session/logout endpoint;
logging out is simply discarding the token client-side.

**Reasoning.** This is the simplest authentication scheme that
satisfies the assessment's token-based auth requirement. An httpOnly
cookie would need CSRF protection and a cookie-parsing layer for
comparatively little benefit in a project with no XSS-prone
third-party scripts. A refresh-token flow is unneeded complexity for
a 2-hour-lived demo token.

**Trade-off, disclosed honestly.** `localStorage` tokens are
readable by any script running on the page, so this design assumes
no XSS vulnerability is introduced elsewhere (React's default escaping
helps, but this is still a real trade-off, not a non-issue). For a
production system handling real payments, I would reconsider this in
favor of httpOnly cookies with CSRF tokens.

---

## 8. No separate `packages/shared` workspace

**Decision.** The frontend defines its own small `types.ts` mirroring
the API's response shapes, duplicated rather than imported from a
shared package.

**Reasoning.** Under the time available, one more workspace package
with its own build step was a cost without a matching benefit: the
shared surface is small (a handful of types), and the two apps are
not developed by different teams who would benefit from an enforced
contract. YAGNI. If this project grew past a single developer or a
single sprint, extracting a shared package would be the first
refactor I'd make.

---

## 9.5. A public landing page and one narrow public endpoint

**Context.** The assessment's `GET /api/events` is explicitly listed as
"Protected," so a logged-out visitor had nothing to look at except a
login form - no sense of what the product actually does.

**Problem.** A reviewer's first impression matters, and "log in before
you can see anything" is a worse first impression than necessary, while
every actual product reference point (Eventbrite, BookMyShow, etc.) shows
real events before asking for an account.

**Alternatives.**
- Leave it as-is: simplest, but a weak first impression, and the
  assessment's own frontend guidance warns against a landing page with
  "mainly marketing claims instead of actual events."
- Build a landing page using fabricated/placeholder event data. Rejected
  outright - indistinguishable from the "fake statistics" / "generic
  illustrations" anti-patterns this project is explicitly trying to avoid,
  and dishonest in the same spirit as fabricating test results.
- Add one narrow, read-only, unauthenticated endpoint
  (`GET /api/public/featured-events`, capped at 6 results, reusing the
  existing `listEvents` service and its upcoming-only filtering) and build
  the landing page against real data.

**Decision.** The third option.

**Reasoning.** This does not weaken any mandatory requirement - every
endpoint the assessment lists as protected (`GET /events`,
`GET /events/search`, booking, cancellation, etc.) is still protected,
untouched. This is a genuinely new, additive, narrowly-scoped endpoint
built test-first, not a loophole in an existing one. The same ticket
price and seat-availability information this endpoint exposes is exactly
what any real public ticketing site shows to a logged-out browser.

**Verification.** `tests/public/featured-events.test.ts` (TDD, red then
green); the redirect-preservation fix in `ProtectedRoute`/`AdminRoute`
(clicking a real event while logged out lands back on that exact event
after logging in) was verified end-to-end with Playwright against the
running dev servers, not assumed from reading the code.

---

## 9. Deferred, not fabricated: Playwright, fast-check, StrykerJS, Reliability Lab, Review Portal

**Decision.** None of these were built. They are listed in the README
as explicit, honest gaps rather than described as "in progress" or
implied to exist.

**Reasoning.** The assessment's own instructions state plainly that
fabricating test results, coverage numbers, or development history is
grounds for rejection. The only acceptable response to running out of
time was to disclose the gap, not to simulate having closed it.
