/**
 * Integration tests for creating, listing and searching events.
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { createEvent, createUser, tokenFor } from "../helpers/factories.js";
import { Role } from "@prisma/client";

const app = createApp();

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    code: "SUMMER-FEST-01",
    name: "Summer Fest",
    description: "An open-air music festival.",
    venue: "City Park",
    category: "CONCERT",
    startsAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString(),
    priceMinor: 150000,
    totalCapacity: 200,
    ...overrides,
  };
}

describe("POST /api/events", () => {
  it("[EVT-02] allows an admin to create an event", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send(validPayload());

    expect(res.status).toBe(201);
    expect(res.body.code).toBe("SUMMER-FEST-01");
    expect(res.body.availableSeats).toBe(200);
  });

  it("[EVT-02] rejects a non-admin with 403", async () => {
    const customer = await createUser({ role: Role.CUSTOMER });
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor(customer)}`)
      .send(validPayload());

    expect(res.status).toBe(403);
  });

  it("[EVT-02] rejects an unauthenticated request with 401", async () => {
    const res = await request(app).post("/api/events").send(validPayload());
    expect(res.status).toBe(401);
  });

  it("[EVT-07] rejects a duplicate event code with 409", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send(validPayload({ code: "DUP-CODE" }));

    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send(validPayload({ code: "dup-code" }));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EVENT_CODE_ALREADY_EXISTS");
  });

  it("[EVT-01] rejects invalid payloads (negative price, zero capacity)", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send(validPayload({ priceMinor: -100, totalCapacity: 0 }));

    expect(res.status).toBe(400);
  });

  it("[EVT-07] prevents two concurrent requests from creating the same code twice", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const token = tokenFor(admin);

    const results = await Promise.all(
      Array.from({ length: 5 }).map(() =>
        request(app)
          .post("/api/events")
          .set("Authorization", `Bearer ${token}`)
          .send(validPayload({ code: "RACE-CODE" })),
      ),
    );

    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);
    expect(successes.length).toBe(1);
    expect(conflicts.length).toBe(4);
  });
});

describe("GET /api/events", () => {
  it("[EVT-03] requires authentication", async () => {
    const res = await request(app).get("/api/events");
    expect(res.status).toBe(401);
  });

  it("[EVT-03] lists only upcoming events by default", async () => {
    const user = await createUser();
    await createEvent({ name: "Future Show", startsAt: new Date(Date.now() + 86_400_000) });
    await createEvent({ name: "Past Show", startsAt: new Date(Date.now() - 86_400_000) });

    const res = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    expect(res.status).toBe(200);
    const names = res.body.data.map((e: { name: string }) => e.name);
    expect(names).toContain("Future Show");
    expect(names).not.toContain("Past Show");
  });
});

describe("GET /api/events/search", () => {
  it("[EVT-04] combines name, category, and price-range filters", async () => {
    const user = await createUser();
    await createEvent({ name: "Jazz Night", category: "CONCERT", priceMinor: 20000 });
    await createEvent({ name: "Jazz Conference", category: "CONFERENCE", priceMinor: 20000 });
    await createEvent({ name: "Jazz Night Deluxe", category: "CONCERT", priceMinor: 900000 });

    const res = await request(app)
      .get("/api/events/search")
      .query({ name: "jazz", category: "CONCERT", priceMax: 50000 })
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].name).toBe("Jazz Night");
  });

  it("[EVT-04] filters by date range", async () => {
    const user = await createUser();
    const near = new Date(Date.now() + 86_400_000);
    const far = new Date(Date.now() + 86_400_000 * 60);
    await createEvent({ name: "Near Event", startsAt: near });
    await createEvent({ name: "Far Event", startsAt: far });

    const res = await request(app)
      .get("/api/events/search")
      .query({ dateFrom: new Date(Date.now()).toISOString(), dateTo: new Date(Date.now() + 86_400_000 * 10).toISOString() })
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    expect(res.status).toBe(200);
    const names = res.body.data.map((e: { name: string }) => e.name);
    expect(names).toContain("Near Event");
    expect(names).not.toContain("Far Event");
  });

  it("[EVT-04] returns an empty list rather than an error when nothing matches", async () => {
    const user = await createUser();
    const res = await request(app)
      .get("/api/events/search")
      .query({ name: "nonexistent-event-xyz" })
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});

describe("GET /api/events/:id", () => {
  it("returns a single event by id", async () => {
    const user = await createUser();
    const event = await createEvent({ name: "Single Lookup" });

    const res = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Single Lookup");
  });

  it("[EVT-09] marks a past event so the client can disable booking", async () => {
    const user = await createUser();
    const event = await createEvent({ startsAt: new Date(Date.now() - 1000) });

    const res = await request(app)
      .get(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    expect(res.status).toBe(200);
    expect(res.body.hasStarted).toBe(true);
  });

  it("returns 404 for a non-existent event", async () => {
    const user = await createUser();
    const res = await request(app)
      .get("/api/events/00000000-0000-0000-0000-000000000000")
      .set("Authorization", `Bearer ${tokenFor(user)}`);
    expect(res.status).toBe(404);
  });
});
