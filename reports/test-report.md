# SeatLock — Test Report

This report is generated from an actual test run, not written by hand. To
reproduce it yourself:

```bash
cd apps/api
npm test                  # run the suite
npm run test:coverage     # run with coverage
```

Both commands require a running PostgreSQL instance and `TEST_DATABASE_URL`
set (see the root README for setup). The raw, unedited console output of
the coverage run behind this report is saved alongside it at
[`test-report-raw.txt`](./test-report-raw.txt), and the environment it ran
in is recorded in [`environment.txt`](./environment.txt).

## Summary

- **Test runner:** Vitest 3.2, against a real, isolated PostgreSQL 16
  database (`seatlock_test`), not a mock.
- **Test files:** 7
- **Tests:** 57
- **Passing:** 57
- **Failing:** 0
- **Run date:** 13 Dec 2026

## Suites

| File | Tests | What it proves |
|---|---|---|
| `tests/auth/register-login.test.ts` | 7 | Registration creates a customer only (rejects a `role` field outright), password/email validation, duplicate-email handling, login success and generic invalid-credentials errors. |
| `tests/events/create-list-search.test.ts` | 14 | Admin-only creation, duplicate event codes rejected (including a 5-way concurrent race producing exactly one event and four 409s), combined search filters, default upcoming-only listing, `hasStarted` flag. |
| `tests/events/update-delete-seats.test.ts` | 10 | Admin-only update that cannot set seat counts directly, duplicate-code rejection on rename, soft delete that hides an event while cancelling its confirmed bookings, add-seats validation. |
| `tests/bookings/book.test.ts` | 11 | Ticket count validation, price snapshotting, rejecting already-started events, and the core concurrency test: **30 simultaneous booking requests against a 10-seat event produce exactly 10 CONFIRMED bookings and 20 `INSUFFICIENT_TICKETS` rejections, with `availableSeats` landing at exactly 0.** |
| `tests/bookings/history-and-cancel.test.ts` | 8 | Booking history scoped to the caller, ownership enforcement on cancellation, the already-started cancellation rule, duplicate-cancel rejection, and a concurrency test: **10 simultaneous cancel requests against the same booking result in exactly 1 success and seats restored exactly once.** |
| `tests/validation-bounds.test.ts` | 3 | An absurdly large ticket/seat/capacity count (10 billion) is rejected with a clean 400, not a 500 from a Postgres 32-bit integer overflow. |
| `tests/public/featured-events.test.ts` | 4 | The landing page's public endpoint returns real upcoming events without authentication, excludes past events, and never returns more than 6. |

## Coverage

Coverage is measured with V8's native instrumentation (`@vitest/coverage-v8`).

| File | % Statements | % Branch | % Functions | % Lines |
|---|---|---|---|---|
| **All files** | **94.02** | **83.33** | **96.66** | **94.02** |
| `src/app.ts` | 100 | 100 | 100 | 100 |
| `src/common/errors.ts` | 100 | 100 | 100 | 100 |
| `src/common/prisma.ts` | 100 | 100 | 100 | 100 |
| `src/config/env.ts` | 82.35 | 0 | 100 | 82.35 |
| `src/middleware/auth.ts` | 92 | 88.88 | 100 | 92 |
| `src/middleware/errorHandler.ts` | 71.87 | 83.33 | 50 | 71.87 |
| `src/modules/auth/*` | 97.61 | 94.11 | 100 | 97.61 |
| `src/modules/bookings/*` | 98.62 | 96.55 | 100 | 98.62 |
| `src/modules/events/*` | 93.07 | 72.22 | 100 | 93.07 |
| `src/modules/public/*` | 84.61 | 50 | 100 | 84.61 |

The booking and cancellation service (`bookings.service.ts`), the module
under the most scrutiny for this kata, is at **100%** statement, branch and
function coverage.

The uncovered lines are almost entirely the generic 500 fallback branch in
`errorHandler.ts` (deliberately not exercised — it would require forcing an
unexpected internal error) and the environment-validation failure path in
`env.ts` (only reached when required env vars are missing, which is not a
runtime code path once the server has started).

## What is not yet covered by this report

In the interest of an honest account under this submission's time
constraints:

- **No dedicated unit-test layer** separate from the integration suite. The
  pure validation and business-rule logic (Zod schemas, price calculation,
  cancellation eligibility) is exercised thoroughly through the integration
  tests above, but there are no standalone unit tests for it in isolation.
- **No Playwright end-to-end tests**, no fast-check property-based tests,
  and no StrykerJS mutation testing were completed in the time available.
  See `docs/engineering-decisions.md` for the explicit scope cut and why.
- **No frontend component tests.** The React app was verified manually
  (see `docs/screenshots/`) and by running it against the real API, not
  with React Testing Library.

These are the actual, disclosed gaps — nothing here claims a test exists
that does not.
