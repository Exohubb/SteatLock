/**
 * Edge-case hardening: ticket counts, seat counts and prices are stored
 * in 32-bit Postgres integer columns. Without an upper bound, a request
 * for an enormous quantity would pass Zod's "is it an integer" check but
 * then fail inside Postgres with an overflow error, surfacing as an
 * unhandled 500 instead of a clean validation error.
 */
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createEvent, createUser, tokenFor } from "./helpers/factories.js";
import { Role } from "@prisma/client";

const app = createApp();
const TOO_LARGE = 10_000_000_000; // exceeds Postgres int4 range

describe("integer-overflow guards", () => {
  it("rejects a booking request for an absurdly large ticket count with 400, not 500", async () => {
    const user = await createUser();
    const event = await createEvent({ availableSeats: 10 });

    const res = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${tokenFor(user)}`)
      .send({ tickets: TOO_LARGE });

    expect(res.status).toBe(400);
  });

  it("rejects an add-seats request for an absurdly large seat count with 400, not 500", async () => {
    const admin = await createUser({ role: Role.ADMIN });
    const event = await createEvent();

    const res = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send({ seats: TOO_LARGE });

    expect(res.status).toBe(400);
  });

  it("rejects event creation with an absurdly large total capacity with 400, not 500", async () => {
    const admin = await createUser({ role: Role.ADMIN });

    const res = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor(admin)}`)
      .send({
        code: "OVERFLOW-TEST",
        name: "Overflow Test",
        venue: "Nowhere",
        category: "CONCERT",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        priceMinor: 100,
        totalCapacity: TOO_LARGE,
      });

    expect(res.status).toBe(400);
  });
});
