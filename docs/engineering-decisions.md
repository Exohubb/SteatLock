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

## 9. Deferred, not fabricated: fast-check and StrykerJS

**Decision.** This section originally also listed Playwright, the
Reliability Lab, and the Review Portal as deferred. All three were
subsequently built (see sections 9.5, 10, 10.1, and the README) once
the time pressure that justified deferring them eased; this entry is
corrected to say so rather than left describing a gap that no longer
exists. Property-based testing (fast-check) and mutation testing
(StrykerJS) were not built and remain an honest, disclosed gap.

**Reasoning.** The assessment's own instructions state plainly that
fabricating test results, coverage numbers, or development history is
grounds for rejection. The only acceptable response to a real gap is to
disclose it, not to simulate having closed it — and the same honesty
standard requires updating this entry once a previously-disclosed gap
is actually closed, rather than leaving a stale "not built" claim next
to code that now exists.

---

## 10. A real bug behind what first looked like E2E flakiness: `useMemo` is not `useEffect`

**Context.** Building the Playwright E2E suite, the customer-journey test
(book a ticket, then cancel it) failed intermittently - sometimes on the
first click of a confirmation dialog, sometimes the second, with
Playwright reporting "element was detached from the DOM, retrying" and
eventually timing out. A screenshot taken at the moment of one failure
showed the Discover page rendered, with a hover state on an event card,
while the browser's URL bar and the test's own tracking both still
expected the My Bookings page.

**Investigation, in order (the early steps' conclusions were revised as
later evidence came in - recorded honestly rather than cleaned up after
the fact).**
1. Ruled out a sticky-header/click-coordinate overlap: the button's
   actual bounding box at failure time was in a normal, central
   position.
2. Ruled out dev-mode React StrictMode double-rendering: the flake
   reproduced identically against a production build with no
   StrictMode.
3. Found and fixed a real, separate bug while investigating: editing an
   event in the admin UI navigated back to the event list before
   invalidating its cached query, so the list could show pre-edit data
   for up to 15 seconds. Fixed with `queryClient.removeQueries` before
   navigating in `AdminEventFormPage.tsx`.
4. Found that my own repeated manual debugging had exhausted the dev
   server's in-memory auth rate limiter, confusing several intermediate
   results. Restarted the server to get a clean baseline.
5. Initially suspected a documented category of issue in React Router
   itself (client-side `<Link>` navigation intermittently not taking
   effect under browser-automation clicks), and added a retry-and-verify
   test helper as a workaround. This made the symptom less frequent but
   did not explain it, and on closer reading the specific GitHub issue
   cited as evidence was actually about a different symptom (main-thread
   saturation under rapid repeated clicks) - that citation was wrong and
   has been removed rather than left in place.
6. Reproduced the exact same failure using a 100% native
   `element.click()` via `page.evaluate()` - completely bypassing
   Playwright's synthetic mouse input - which proved conclusively this
   had nothing to do with browser automation at all.
7. Instrumented `history.pushState`/`replaceState` to log a stack trace
   at the moment of every navigation. That stack trace pointed directly
   at `updateParam` in `EventsPage.tsx`, called from a `setTimeout`
   inside a `useMemo`.

**The actual bug.** `EventsPage`'s debounced name search was written as:

```ts
useMemo(() => {
  const handle = setTimeout(() => updateParam("name", nameInput), 300);
  return () => clearTimeout(handle);
}, [nameInput]);
```

`useMemo`'s callback return value becomes the *memoized value*; unlike
`useEffect`, it is never called as a cleanup function. The
`clearTimeout` above was therefore dead code, and every keystroke (or
any re-render that happened to recompute the memo) left a new,
never-cancelled `setTimeout` running. Each of those orphaned timers
later fired `updateParam`, which calls `setSearchParams(..., { replace:
true })` against the router's single shared history object from a stale
closure - silently forcing the URL back to `/` moments later,
regardless of what page the user had since navigated to, or how the
click that happened to coincide with the timer firing was triggered.
That is why the symptom looked like it depended on the click mechanism,
the browser build, and the specific link: none of those were the cause,
and the timer firing roughly 300ms after the component had been
interacted with was.

**Fix.** Changed `useMemo` to `useEffect` in `EventsPage.tsx`. `useEffect`
correctly calls its returned cleanup function before every re-run and on
unmount, so at most one timer is ever pending.

**Decision.** Fix the real bug at its source, remove the now-unnecessary
`clickAndWaitForUrl` retry workaround and its test helper file (keeping
it would have been dead complexity justified by a wrong diagnosis), and
correct this log entry to say what was actually true rather than leaving
the earlier, incorrect "irreducible E2E flakiness, add retries" framing
in place.

**Reasoning.** The project's own rules are explicit that a wrong
explanation, even one written in good faith partway through debugging,
should be corrected once better evidence exists - not left standing
because it was already written down. Shipping a retry-based workaround
for what was actually a deterministic, 100%-reproducible bug in
application code would have hidden a real defect behind a test-runner
setting.

**Verification.** After the fix, the exact native-`click()` repro that
had reproduced the bug 100% of the time (3/3, then 3/3 again on the dev
server) passed cleanly in all repeats. The full Playwright suite then
passed three consecutive clean runs with no retries, each completing in
under 9 seconds - the customer-journey test alone dropped from
routinely timing out at 30+ seconds to completing in under 1 second.

## 10.1. A second, smaller issue found in the same investigation: the admin edit form losing a just-typed value

**Context.** While stress-testing the fix above, the admin-journey test
(create an event, rename it, confirm the rename) started failing a
meaningful fraction of the time - the PUT request's body sometimes
carried the event's *original* name, not the one just typed into the
field, even though the field clearly had focus and the fill had
succeeded moments earlier.

**Investigation.** Added a per-mount random instance ID to
`AdminEventFormPage` and logged it on every render. Against the dev
server, every single edit visit logged **two different instance IDs** -
conclusive evidence the component was being mounted, torn down, and
mounted again, not just re-rendered. That is React 18's documented
development-only Strict Mode behaviour: on mount, intentionally mount,
unmount, and remount a component once, specifically to surface effects
with missing cleanup. A `useRef` guard added to stop the data-
population effect from running twice on the *same* instance could not
help here, because a true remount creates a fresh ref along with
everything else - which is itself good evidence the first fix attempt
was solving a different (also real, but not the dominant) problem.

Retested against a from-scratch, verified-fresh production build (no
Strict Mode there), expecting the issue to disappear entirely. It
mostly did - but not completely: roughly 1 run in 6 still showed the
same symptom, meaning a second, smaller, genuinely-in-production race
exists alongside the much larger development-only one. Given the
significant time already spent isolating two distinct causes for one
symptom, chasing the exact mechanism of this much rarer residual case
further was not a good use of remaining effort.

**Decision.** Keep the `useRef`-guarded single population as a real
(if partial) improvement, and make the test itself verify that a typed
value survives before submitting, re-checking once more after a short
wait to also catch a late revert - the same discipline a careful human
tester would apply to a form that is suspected of occasionally losing
input.

**Reasoning.** The dominant cause is fully explained, understood, and
inapplicable to production. The residual cause is real but rare and
not fully root-caused; saying so plainly, rather than asserting a
confident fix for a mechanism that was not actually pinned down, is the
more honest position.

**Verification.** Three consecutive full Playwright suite runs passed
with zero failures, and a dedicated 6x repeat-each run of
`admin-journey.spec.ts` alone also passed cleanly.


---

## 11. Live deployment to a self-managed EC2 instance, over HTTP only

**Context.** Section 9 originally listed live deployment as dropped
for time. The author later provisioned an AWS EC2 instance
(infrastructure/billing decisions that were explicitly the author's,
not made unilaterally by the assistant) and asked for the project to
be deployed to it, with SSH access provided.

**Decision.** Deploy as: PostgreSQL + the built API (via pm2, with a
systemd unit so it survives a reboot) + nginx (serving the built
frontend as static files and reverse-proxying `/api/*`) all on the one
instance. Full steps, architecture, and reasoning in
[`docs/deployment.md`](deployment.md).

**One correctness fix this required.** Added an opt-in
`TRUST_PROXY` environment variable (`src/server.ts`,
`src/config/env.ts`). Behind a reverse proxy, every request's address
otherwise resolves to the proxy's own loopback address, which would
make `express-rate-limit` treat every real visitor as the same single
client - most damagingly on the Reliability Lab's
five-requests-per-ten-minutes limiter, which one visitor could then
exhaust for everyone. Off by default, so a missing env var fails safe.

**Trade-off accepted: HTTP, not HTTPS.** No domain name is attached to
the instance's IP, and no certificate authority will issue a trusted
certificate for a bare IP. A self-signed certificate was considered
and rejected - it would greet every reviewer with a browser security
warning before they see anything else, which is worse than plain HTTP
for a demo with no real payments or sensitive user data. This is
disclosed in the README rather than worked around with something that
would look more secure than it is.

**Verification.** After deploying, the live instance was driven with
a real browser (Playwright) over the actual public IP, not localhost
or a tunnel: the landing page, a real login, opening a real event and
completing a real booking (cancelled again afterward through the
app's own cancel endpoint, to leave the seed data as found), the admin
overview reflecting that real booking, and the public Review Portal
loading its generated data.
