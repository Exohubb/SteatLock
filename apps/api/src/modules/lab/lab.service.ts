/**
 * The Reliability Lab: fires real, concurrent HTTP requests at this
 * server's own booking endpoint against a disposable fixture event and
 * disposable fixture users, then reports measured results honestly.
 *
 * This is not a simulation and not a precomputed answer. Every number in
 * the report comes from either an actual HTTP response received during
 * the run, or a database read taken after it. A run that overbooks, or
 * that produces unexpected errors, is reported as such.
 *
 * Isolation: the fixture event is flagged isLabFixture=true, which every
 * customer- and admin-facing query excludes (see events.service.ts).
 * Everything created here - the event, the fixture users, and any
 * bookings they make - is deleted again before the response is sent.
 *
 * Safety: hard caps on seats/attempts/tickets-per-attempt (see
 * lab.schemas.ts), a global single-run lock, a cooldown between runs, and
 * a hard execution-time budget enforced with AbortController.
 */
import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import { Role, type PrismaClient } from "@prisma/client";
import { AppError } from "../../common/errors.js";
import { issueToken } from "../auth/auth.service.js";
import type { RunScenarioInput } from "./lab.schemas.js";

const COOLDOWN_MS = 10_000;
const EXECUTION_BUDGET_MS = 25_000;
const FIXTURE_PASSWORD_HASH_COST = 4; // throwaway accounts; speed over strength

let runInProgress = false;
let lastRunFinishedAt: number | null = null;

/**
 * Test-only: resets the in-memory lock/cooldown state. Without this,
 * tests in the same process would interfere with each other's cooldown
 * window, and the only alternative would be sleeping past the real
 * cooldown in every test, which is slow and still not deterministic.
 * Never called from production code paths.
 */
export function __resetLabStateForTests() {
  runInProgress = false;
  lastRunFinishedAt = null;
}

function percentile(sortedLatencies: number[], p: number): number {
  if (sortedLatencies.length === 0) return 0;
  const index = Math.min(sortedLatencies.length - 1, Math.floor((p / 100) * sortedLatencies.length));
  return Math.round(sortedLatencies[index] as number);
}

interface AttemptResult {
  status: number;
  errorCode?: string;
  latencyMs: number;
}

async function fireBookingAttempt(baseUrl: string, eventId: string, token: string, tickets: number): Promise<AttemptResult> {
  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), EXECUTION_BUDGET_MS);
  try {
    const res = await fetch(`${baseUrl}/api/events/${eventId}/book`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tickets }),
      signal: controller.signal,
    });
    const latencyMs = performance.now() - startedAt;
    const body = (await res.json().catch(() => ({}))) as { error?: { code?: string } };
    return { status: res.status, errorCode: body.error?.code, latencyMs };
  } catch {
    // A genuine network-level failure (timeout, abort, connection reset).
    // Reported honestly as unexpected, never silently dropped.
    return { status: 0, errorCode: "NETWORK_ERROR", latencyMs: performance.now() - startedAt };
  } finally {
    clearTimeout(timeout);
  }
}

export async function runScenario(prisma: PrismaClient, baseUrl: string, input: RunScenarioInput) {
  if (runInProgress) {
    throw new AppError(409, "LAB_RUN_IN_PROGRESS", "Another Reliability Lab run is already in progress.");
  }
  if (lastRunFinishedAt && Date.now() - lastRunFinishedAt < COOLDOWN_MS) {
    const remaining = Math.ceil((COOLDOWN_MS - (Date.now() - lastRunFinishedAt)) / 1000);
    throw new AppError(429, "LAB_COOLDOWN_ACTIVE", `Please wait ${remaining}s before starting another run.`);
  }

  runInProgress = true;
  const runId = randomUUID().slice(0, 8);
  const userIds: string[] = [];
  let eventId: string | null = null;

  try {
    const startedAt = Date.now();

    const passwordHash = await bcrypt.hash(`lab-fixture-${runId}`, FIXTURE_PASSWORD_HASH_COST);
    const users = await Promise.all(
      Array.from({ length: input.attempts }).map((_, i) =>
        prisma.user.create({
          data: {
            email: `lab-${runId}-${i}@lab.invalid`,
            name: `Lab User ${i + 1}`,
            passwordHash,
            role: Role.CUSTOMER,
          },
        }),
      ),
    );
    userIds.push(...users.map((u) => u.id));

    const event = await prisma.event.create({
      data: {
        code: `LAB-${runId}`,
        name: "Reliability Lab fixture (not a real event)",
        venue: "Reliability Lab",
        category: "OTHER",
        startsAt: new Date(Date.now() + 60 * 60 * 1000),
        priceMinor: 100,
        totalCapacity: input.seats,
        availableSeats: input.seats,
        isLabFixture: true,
      },
    });
    eventId = event.id;

    const tokens = users.map((u) => issueToken({ id: u.id, email: u.email, name: u.name, role: u.role }));

    const results = await Promise.all(
      tokens.map((token) => fireBookingAttempt(baseUrl, event.id, token, input.ticketsPerAttempt)),
    );

    const durationMs = Date.now() - startedAt;

    const succeeded = results.filter((r) => r.status === 201).length;
    const expectedRejections = results.filter((r) => r.status === 409 && r.errorCode === "INSUFFICIENT_TICKETS").length;
    const unexpectedErrors = results.length - succeeded - expectedRejections;

    // A per-request log, not just the aggregate: every attempt this run
    // actually fired, in the order its response was received, so a
    // reviewer can see individual outcomes rather than only totals.
    const attemptLog = results.map((r, i) => ({
      index: i + 1,
      httpStatus: r.status,
      outcome: (r.status === 201
        ? "succeeded"
        : r.status === 409 && r.errorCode === "INSUFFICIENT_TICKETS"
          ? "rejected"
          : "unexpected_error") as "succeeded" | "rejected" | "unexpected_error",
      errorCode: r.errorCode ?? null,
      latencyMs: Math.round(r.latencyMs),
    }));

    const [finalEvent, confirmedAggregate] = await Promise.all([
      prisma.event.findUniqueOrThrow({ where: { id: event.id } }),
      prisma.booking.aggregate({ where: { eventId: event.id, status: "CONFIRMED" }, _sum: { tickets: true }, _count: true }),
    ]);

    const ticketsAllocated = confirmedAggregate._sum.tickets ?? 0;
    const overbookedTickets = Math.max(0, ticketsAllocated - input.seats);
    const dbConsistencyVerified =
      finalEvent.availableSeats >= 0 && finalEvent.availableSeats + ticketsAllocated === input.seats;

    const latencies = results.map((r) => r.latencyMs).sort((a, b) => a - b);

    return {
      attemptsRequested: input.attempts,
      seatsAvailable: input.seats,
      ticketsPerAttempt: input.ticketsPerAttempt,
      succeeded,
      expectedRejections,
      unexpectedErrors,
      ticketsAllocated,
      remainingInventory: finalEvent.availableSeats,
      overbookedTickets,
      dbConsistencyVerified,
      durationMs,
      responseTimeMs: {
        min: latencies.length ? Math.round(latencies[0] as number) : 0,
        p50: percentile(latencies, 50),
        p95: percentile(latencies, 95),
        max: latencies.length ? Math.round(latencies[latencies.length - 1] as number) : 0,
      },
      attempts: attemptLog,
    };
  } finally {
    // Cleanup runs even if something above threw, so a failed run never
    // leaves fixtures behind. Bookings before the event (foreign key),
    // then the event, then the users.
    if (eventId) {
      await prisma.booking.deleteMany({ where: { eventId } });
      await prisma.event.delete({ where: { id: eventId } }).catch(() => undefined);
    }
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    runInProgress = false;
    lastRunFinishedAt = Date.now();
  }
}
