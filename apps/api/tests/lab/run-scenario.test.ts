/**
 * Integration tests for the Reliability Lab. These start a real HTTP
 * listener on an ephemeral port, exactly like the production process
 * does, so the lab's internal fan-out is genuine network traffic through
 * the full middleware stack - not an in-process shortcut.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { createUser, tokenFor } from "../helpers/factories.js";
import { prisma } from "../../src/common/prisma.js";
import { Role } from "@prisma/client";
import { __resetLabStateForTests } from "../../src/modules/lab/lab.service.js";

const app = createApp();
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  baseUrl = `http://127.0.0.1:${port}`;
  app.set("baseUrl", baseUrl);
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

// The lab's run-lock and cooldown are deliberately process-wide state
// (see lab.service.ts), so without resetting it between tests, one
// test's successful run would trigger the cooldown for the next one.
beforeEach(() => __resetLabStateForTests());

describe("POST /api/lab/run", () => {
  it("requires authentication", async () => {
    const res = await request(app).post("/api/lab/run").send({ seats: 5, attempts: 5 });
    expect(res.status).toBe(401);
  });

  it("rejects a non-admin with 403", async () => {
    const customer = await createUser({ role: Role.CUSTOMER });
    const res = await request(app)
      .post("/api/lab/run")
      .set("Authorization", `Bearer ${tokenFor(customer)}`)
      .send({ seats: 5, attempts: 5 });
    expect(res.status).toBe(403);
  });

  it("rejects attempts or seats beyond the hard safety caps", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const token = tokenFor(admin);

    const tooManyAttempts = await request(app)
      .post("/api/lab/run")
      .set("Authorization", `Bearer ${token}`)
      .send({ seats: 10, attempts: 10_000 });
    expect(tooManyAttempts.status).toBe(400);

    const tooManySeats = await request(app)
      .post("/api/lab/run")
      .set("Authorization", `Bearer ${token}`)
      .send({ seats: 100_000, attempts: 5 });
    expect(tooManySeats.status).toBe(400);
  });

  it(
    "[REL-01] runs a real concurrent-overselling scenario, reports honest measured results, " +
      "and leaves the database exactly as it was before the run",
    async () => {
      const admin = await createUser({ role: Role.ADMIN });

      const usersBefore = await prisma.user.count();
      const eventsBefore = await prisma.event.count();

      const res = await request(app)
        .post("/api/lab/run")
        .set("Authorization", `Bearer ${tokenFor(admin)}`)
        .send({ seats: 10, attempts: 30, ticketsPerAttempt: 1 });

      expect(res.status).toBe(200);
      expect(res.body.succeeded).toBe(10);
      expect(res.body.expectedRejections).toBe(20);
      expect(res.body.unexpectedErrors).toBe(0);
      expect(res.body.ticketsAllocated).toBe(10);
      expect(res.body.remainingInventory).toBe(0);
      expect(res.body.overbookedTickets).toBe(0);
      expect(res.body.dbConsistencyVerified).toBe(true);
      expect(typeof res.body.durationMs).toBe("number");
      expect(typeof res.body.responseTimeMs.p95).toBe("number");

      // Isolation: no fixture is left behind, and the user/event counts
      // return to exactly what they were before the run.
      const usersAfter = await prisma.user.count();
      const eventsAfter = await prisma.event.count();
      expect(usersAfter).toBe(usersBefore);
      expect(eventsAfter).toBe(eventsBefore);

      const labEvents = await prisma.event.findMany({ where: { isLabFixture: true } });
      expect(labEvents).toHaveLength(0);
    },
    30_000,
  );

  it(
    "[REL-02] reports a per-request log so a reviewer can see each individual attempt, not just the aggregate",
    async () => {
      const admin = await createUser({ role: Role.ADMIN });

      const res = await request(app)
        .post("/api/lab/run")
        .set("Authorization", `Bearer ${tokenFor(admin)}`)
        .send({ seats: 4, attempts: 10, ticketsPerAttempt: 1 });

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.attempts)).toBe(true);
      expect(res.body.attempts).toHaveLength(10);

      for (const entry of res.body.attempts) {
        expect(typeof entry.index).toBe("number");
        expect(typeof entry.httpStatus).toBe("number");
        expect(["succeeded", "rejected", "unexpected_error"]).toContain(entry.outcome);
        expect(typeof entry.latencyMs).toBe("number");
      }

      const succeededEntries = res.body.attempts.filter((a: { outcome: string }) => a.outcome === "succeeded");
      const rejectedEntries = res.body.attempts.filter((a: { outcome: string }) => a.outcome === "rejected");
      expect(succeededEntries).toHaveLength(res.body.succeeded);
      expect(rejectedEntries).toHaveLength(res.body.expectedRejections);
      // Every rejected attempt should carry the real error code the server returned.
      for (const entry of rejectedEntries) {
        expect(entry.errorCode).toBe("INSUFFICIENT_TICKETS");
      }
    },
    30_000,
  );

  it("a lab run is never visible through the normal events listing while isolated by the flag", async () => {
    // Directly verifies the isolation mechanism itself: a lab-flagged
    // event is excluded from listEvents regardless of timing.
    const user = await createUser();
    const labEvent = await prisma.event.create({
      data: {
        code: "LAB-VISIBILITY-CHECK",
        name: "Should never be visible",
        venue: "Lab",
        category: "OTHER",
        startsAt: new Date(Date.now() + 3_600_000),
        priceMinor: 0,
        totalCapacity: 1,
        availableSeats: 1,
        isLabFixture: true,
      },
    });

    const res = await request(app).get("/api/events").set("Authorization", `Bearer ${tokenFor(user)}`);
    expect(res.body.data.some((e: { id: string }) => e.id === labEvent.id)).toBe(false);

    await prisma.event.delete({ where: { id: labEvent.id } });
  });

  it("enforces a cooldown between runs", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const token = tokenFor(admin);

    const first = await request(app)
      .post("/api/lab/run")
      .set("Authorization", `Bearer ${token}`)
      .send({ seats: 2, attempts: 2 });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post("/api/lab/run")
      .set("Authorization", `Bearer ${token}`)
      .send({ seats: 2, attempts: 2 });
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe("LAB_COOLDOWN_ACTIVE");
  }, 30_000);
});

describe("GET /api/lab/scenarios", () => {
  it("lists the documented business-rule scenarios", async () => {
    const user = await createUser();
    const res = await request(app).get("/api/lab/scenarios").set("Authorization", `Bearer ${tokenFor(user)}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(5);
    expect(res.body.data[0]).toHaveProperty("testFile");
  });
});
