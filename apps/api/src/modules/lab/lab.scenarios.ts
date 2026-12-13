/**
 * A static description of the business-rule scenarios this project
 * actually verifies, each pointing at the real test file and test name
 * that proves it. This is documentation generated from the real test
 * suite's structure, not a claim with nothing behind it - every path and
 * test name below exists in the repository and is run in CI.
 */
export const labScenarios = [
  {
    id: "overbooking",
    title: "Booking more tickets than available",
    expectedBehaviour: "Rejected with 409 INSUFFICIENT_TICKETS; inventory unchanged.",
    testFile: "apps/api/tests/bookings/book.test.ts",
    testName: "[BKG-03] rejects a request for more tickets than available, without changing inventory",
  },
  {
    id: "zero-tickets",
    title: "Booking zero tickets",
    expectedBehaviour: "Rejected with 400; inventory unchanged.",
    testFile: "apps/api/tests/bookings/book.test.ts",
    testName: "[BKG-02] rejects an invalid ticket count (0) without changing inventory",
  },
  {
    id: "negative-tickets",
    title: "Booking negative tickets",
    expectedBehaviour: "Rejected with 400; inventory unchanged.",
    testFile: "apps/api/tests/bookings/book.test.ts",
    testName: "[BKG-02] rejects an invalid ticket count (-1) without changing inventory",
  },
  {
    id: "fractional-tickets",
    title: "Booking a fractional number of tickets",
    expectedBehaviour: "Rejected with 400; inventory unchanged.",
    testFile: "apps/api/tests/bookings/book.test.ts",
    testName: "[BKG-02] rejects an invalid ticket count (1.5) without changing inventory",
  },
  {
    id: "started-event-booking",
    title: "Booking an already-started event",
    expectedBehaviour: "Rejected with 409 EVENT_ALREADY_STARTED; inventory unchanged.",
    testFile: "apps/api/tests/bookings/book.test.ts",
    testName: "[BKG-04] rejects booking an event that has already started",
  },
  {
    id: "duplicate-event-code",
    title: "Creating a duplicate event code",
    expectedBehaviour: "Rejected with 409; enforced at the database's unique index, not only application code.",
    testFile: "apps/api/tests/events/create-list-search.test.ts",
    testName: "[EVT-07] rejects a duplicate event code with 409",
  },
  {
    id: "concurrent-duplicate-code",
    title: "Concurrent duplicate event code creation",
    expectedBehaviour: "Exactly one of five simultaneous requests for the same code succeeds.",
    testFile: "apps/api/tests/events/create-list-search.test.ts",
    testName: "[EVT-07] prevents two concurrent requests from creating the same code twice",
  },
  {
    id: "cancel-others-booking",
    title: "Cancelling another user's booking",
    expectedBehaviour: "Rejected with 403; the booking's status is untouched.",
    testFile: "apps/api/tests/bookings/history-and-cancel.test.ts",
    testName: "[CAN-01] rejects cancellation by a user who does not own the booking",
  },
  {
    id: "double-cancel",
    title: "Cancelling the same booking twice",
    expectedBehaviour: "The second attempt is rejected with 409 BOOKING_ALREADY_CANCELLED.",
    testFile: "apps/api/tests/bookings/history-and-cancel.test.ts",
    testName: "[CAN-05] rejects cancelling the same booking twice",
  },
  {
    id: "concurrent-cancellation",
    title: "Concurrent cancellation of one booking",
    expectedBehaviour: "10 simultaneous cancel requests: exactly 1 succeeds, seats restored exactly once.",
    testFile: "apps/api/tests/bookings/history-and-cancel.test.ts",
    testName: "[CAN-06] restores seats exactly once under a concurrent double-cancel race",
  },
  {
    id: "unauthorized-admin-op",
    title: "Unauthorized admin operations",
    expectedBehaviour: "A customer token is rejected with 403 on every admin-only endpoint.",
    testFile: "apps/api/tests/events/create-list-search.test.ts",
    testName: "[EVT-02] rejects a non-admin with 403",
  },
  {
    id: "historical-price",
    title: "Historical booking price preservation",
    expectedBehaviour: "A later price change on the event never alters an existing booking's stored price.",
    testFile: "apps/api/tests/bookings/book.test.ts",
    testName: "[BKG-07] keeps a booking's price unchanged after the event price later changes",
  },
  {
    id: "idempotent-retry",
    title: "Idempotent request retries",
    expectedBehaviour: "A repeated Idempotency-Key with the same payload replays the original booking; 10 concurrent retries create exactly one.",
    testFile: "apps/api/tests/bookings/idempotency.test.ts",
    testName: "[REL-03] under concurrent retries with the same key, creates exactly one booking",
  },
  {
    id: "concurrent-overselling",
    title: "Concurrent booking of the final tickets",
    expectedBehaviour: "30 simultaneous requests for 1 ticket against a 10-seat event: exactly 10 succeed, 20 rejected, seats land at exactly 0. Also runnable live below.",
    testFile: "apps/api/tests/bookings/book.test.ts",
    testName: "[REL-01] never oversells under concurrent load: 30 simultaneous requests for 1 ticket against an event with 10 seats result in exactly 10 confirmed bookings",
  },
] as const;
